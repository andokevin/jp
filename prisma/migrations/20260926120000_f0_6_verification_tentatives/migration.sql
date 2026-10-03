-- F0.6 — Vérification boutique (KYC), étape base de données.
-- Spécification : docs/specs/F0.6-verification-technique.md §2, §3, §6.3, §7.
--
-- Deux niveaux : le DOSSIER (`verification_request`, ce que la boutique voit)
-- et la TENTATIVE (`verification_session`, un passage chez Didit). Aucune
-- donnée lue sur la pièce n'entre ici (D3) : ni nom, ni date de naissance, ni
-- numéro, ni URL de session. Seuls des verdicts booléens et des codes.

-- Réversible : l'inverse exact est dans `down.sql`, à côté (Prisma ne joue
-- que `migration.sql`). Tout ou rien : une migration à moitié appliquée
-- laisserait une empreinte modifiable.
BEGIN;

-- 1. Le dossier : ce que la boutique DÉCLARE, et le refus qui ferme pour de bon.
--    `declared_msisdn` n'est recopié dans `shop.mobile_money_msisdn` qu'à
--    l'approbation : jusque-là, rien n'est vérifié.
ALTER TABLE "verification_request"
  ADD COLUMN "declared_msisdn"      TEXT,
  ADD COLUMN "declared_holder_name" TEXT,
  ADD COLUMN "definitive_refusal"   BOOLEAN NOT NULL DEFAULT false;

-- R-V6 : un refus définitif (minorité) est, par construction, un refus.
-- Sans cette contrainte, un dossier `pending` marqué définitif bloquerait une
-- personne sans qu'aucun verdict n'ait été rendu.
ALTER TABLE "verification_request"
  ADD CONSTRAINT "verification_request_refus_definitif_est_un_refus"
  CHECK (NOT "definitive_refusal" OR "state" = 'rejected');

-- Et un dossier fermé pour minorité ne se rouvre pas. Pour un nouveau dépôt
-- sur le MÊME compte, l'empreinte ne protège rien — elle appartient déjà à ce
-- compte : ce booléen est le seul verrou. Sans ce déclencheur,
-- `SET definitive_refusal = false, state = 'pending'` rouvrirait R-V6 en une
-- requête. Tous rôles, propriétaire compris.
CREATE OR REPLACE FUNCTION "verification_request_refus_definitif_fige"() RETURNS trigger AS $$
BEGIN
  IF OLD."definitive_refusal" THEN
    RAISE EXCEPTION
      'Dossier de verification ferme definitivement (R-V6), il ne se modifie plus.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "verification_request_refus_definitif"
  BEFORE UPDATE ON "verification_request"
  FOR EACH ROW EXECUTE FUNCTION "verification_request_refus_definitif_fige"();

-- 2. La tentative.
CREATE TABLE "verification_session" (
    "id"                  UUID NOT NULL,
    "request_id"          UUID NOT NULL,
    "provider"            TEXT NOT NULL DEFAULT 'didit',
    -- La clé qui rend le traitement d'un webhook idempotent.
    "provider_session_id" TEXT NOT NULL,
    "workflow_id"         TEXT NOT NULL,
    "workflow_version"    INTEGER NOT NULL,
    -- La chaîne BRUTE du prestataire, volontairement pas une énumération (D10) :
    -- un statut nouveau chez Didit ne doit pas faire échouer l'écriture.
    "provider_status"     TEXT NOT NULL,
    -- Un verdict par point de contrôle ; NULL = pas encore rendu.
    "document_ok"         BOOLEAN,
    "liveness_ok"         BOOLEAN,
    "face_match_ok"       BOOLEAN,
    "aml_ok"              BOOLEAN,
    "is_adult"            BOOLEAN,
    "name_matches"        BOOLEAN,
    -- Les codes `risk` du prestataire, tels quels. Aucun texte libre.
    "warnings"            TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "decision_reason"     TEXT,
    "created_at"          TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at"          TIMESTAMPTZ(6),
    -- Dernière lecture de `GET /decision/` : la réconciliation (§7) ne relit
    -- pas une tentative lue il y a moins de dix minutes.
    "last_checked_at"     TIMESTAMPTZ(6),
    "decided_at"          TIMESTAMPTZ(6),

    CONSTRAINT "verification_session_pkey" PRIMARY KEY ("id"),
    -- Décidée ⇔ finale. C'est la condition du compare-and-swap (§6.3) :
    -- `decided_at IS NULL` doit vouloir dire exactement « verdict pas encore
    -- rendu ». Une tentative Approved sans date passerait deux fois ; une
    -- tentative datée mais non finale ne passerait jamais.
    CONSTRAINT "verification_session_decidee_ssi_finale"
      CHECK (("decided_at" IS NOT NULL) = ("provider_status" IN ('Approved', 'Declined')))
);

CREATE UNIQUE INDEX "verification_session_provider_session_id_key"
  ON "verification_session"("provider_session_id");
CREATE INDEX "verification_session_request_id_created_at_idx"
  ON "verification_session"("request_id", "created_at");
-- Le balayage de réconciliation : tentatives non finales, les plus anciennes d'abord.
CREATE INDEX "verification_session_provider_status_created_at_idx"
  ON "verification_session"("provider_status", "created_at");

ALTER TABLE "verification_session"
  ADD CONSTRAINT "verification_session_request_id_fkey"
  FOREIGN KEY ("request_id") REFERENCES "verification_request"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Invariant 3 : un état final ne se quitte pas. Le compare-and-swap de
-- l'application le garantit déjà ; le déclencheur le garantit contre TOUT
-- `UPDATE`, y compris celui écrit à la main un jour d'incident.
--
-- CONTRAT POUR LE CODE : tout `UPDATE verification_session` porte
-- `AND decided_at IS NULL`. Un déclencheur BEFORE UPDATE ne s'exécute que sur
-- les lignes retenues par le WHERE : avec ce filtre, un rejeu tardif touche
-- zéro ligne ; sans lui, il lève une exception et la tâche est rejouée en
-- boucle. Les verdicts et le refus JP (§6.2) s'écrivent donc DANS la requête
-- du compare-and-swap, jamais après.
CREATE OR REPLACE FUNCTION "verification_session_finale_figee"() RETURNS trigger AS $$
BEGIN
  IF OLD."decided_at" IS NOT NULL THEN
    RAISE EXCEPTION
      'Tentative de verification deja decidee (%), elle ne se modifie plus. Ouvrez une tentative nouvelle.',
      OLD."provider_status";
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "verification_session_decision_definitive"
  BEFORE UPDATE ON "verification_session"
  FOR EACH ROW EXECUTE FUNCTION "verification_session_finale_figee"();

-- Les verdicts s'écrivent après coup : UPDATE doit rester permis. DELETE non :
-- la tentative EST la trace du décideur (DP-05, aucun décideur humain).
-- La purge des trente jours clôt en `Expired`, elle n'efface pas.
REVOKE DELETE ON "verification_session" FROM jp_app;

-- 3. L'anti-redépôt (D4) : HMAC-SHA256 de (état émetteur, numéro de pièce).
--    La clé primaire EST l'invariant 4 : une empreinte, un compte.
CREATE TABLE "identity_fingerprint" (
    "fingerprint"   TEXT NOT NULL,
    "user_id"       UUID NOT NULL,
    "first_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "identity_fingerprint_pkey" PRIMARY KEY ("fingerprint"),
    -- Un HMAC-SHA256 en hexadécimal : 64 caractères [0-9a-f]. Refuse qu'on y
    -- range un numéro de pièce en clair par erreur.
    CONSTRAINT "identity_fingerprint_est_un_hmac"
      CHECK ("fingerprint" ~ '^[0-9a-f]{64}$')
);

CREATE INDEX "identity_fingerprint_user_id_idx" ON "identity_fingerprint"("user_id");

ALTER TABLE "identity_fingerprint"
  ADD CONSTRAINT "identity_fingerprint_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "app_user"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Pas une précaution de style : `ALTER DEFAULT PRIVILEGES` accorde UPDATE et
-- DELETE à toute table nouvelle (piège déjà tombé deux fois : écriture
-- financière, access_token). Une empreinte effaçable, c'est R-V6 contournable
-- en une requête : un mineur refusé efface la ligne et redépose sous un autre
-- compte.
REVOKE UPDATE, DELETE ON "identity_fingerprint" FROM jp_app;

COMMIT;
