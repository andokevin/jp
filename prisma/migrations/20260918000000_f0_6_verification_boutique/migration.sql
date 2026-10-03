-- ═══════════════════════════════════════════════════════════════════════════
-- F0.6 — vérification boutique (KYC) chez le prestataire
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Spécification : docs/specs/F0.6-verification-technique.md §3.
--
-- Deux niveaux : le DOSSIER (`verification_request`, ce que la boutique voit)
-- et la TENTATIVE (`verification_session`, ce que le prestataire voit). Une
-- interruption, une expiration ou un refus suivi d'un nouvel essai ouvrent une
-- tentative nouvelle ; le dossier, lui, survit.
--
-- `identity_document` disparaît : elle décrivait un monde où JP détient les
-- fichiers (D1). Ce qui reste d'une pièce, c'est une EMPREINTE de son numéro,
-- pour qu'elle ne serve qu'à un seul compte (D4).

BEGIN;

-- ── verification_request : les noms remis d'aplomb ──────────────────────────
--
-- L'anglicisation (20260908130000) a renommé les colonnes et pas les
-- contraintes ni les index : ils portent encore les noms français. On les
-- remet sur la convention Prisma au passage, comme F0.2 l'a fait pour
-- `session` — sinon le premier `prisma migrate diff` les verrait en dérive.

ALTER TABLE "verification_request"
  RENAME CONSTRAINT "demande_verification_pkey" TO "verification_request_pkey";
ALTER TABLE "verification_request"
  RENAME CONSTRAINT "demande_verification_demandeur_id_fkey" TO "verification_request_requester_id_fkey";
ALTER TABLE "verification_request"
  RENAME CONSTRAINT "demande_verification_decide_par_id_fkey" TO "verification_request_decided_by_id_fkey";
ALTER INDEX "demande_verification_statut_cree_le_idx"
  RENAME TO "verification_request_state_created_at_idx";

-- ── verification_request : les trois colonnes du dossier (§3.1) ─────────────
--
-- `declared_msisdn` n'est recopié dans `shop.mobile_money_msisdn` QU'À
-- l'approbation : jusque-là, rien n'est vérifié. `final_refusal` existe pour
-- que le blocage de R-V6 se lise dans une colonne, pas dans un motif texte.

ALTER TABLE "verification_request"
  ADD COLUMN "declared_msisdn"      TEXT,
  ADD COLUMN "declared_holder_name" TEXT,
  ADD COLUMN "final_refusal"        BOOLEAN NOT NULL DEFAULT false;

-- Un refus définitif est forcément un refus. Sans ce CHECK, un dossier
-- `pending` marqué définitif serait bloqué pour toujours sans jamais avoir été
-- décidé — et rien à l'écran ne dirait pourquoi.
ALTER TABLE "verification_request"
  ADD CONSTRAINT "verification_request_final_refusal_check"
  CHECK ("final_refusal" = false OR "state" = 'rejected');

-- ── verification_session : la tentative (§3.2) ──────────────────────────────
--
-- `provider_status` est du TEXTE, pas une énumération (D10) : le vocabulaire
-- est celui du prestataire, et chaque valeur nouvelle chez lui deviendrait une
-- migration chez nous. Pas de colonne pour l'URL de session : c'est un droit
-- au porteur, on la redemande au prestataire.

CREATE TABLE "verification_session" (
    "id"                  UUID NOT NULL,
    "request_id"          UUID NOT NULL,
    "provider"            TEXT NOT NULL DEFAULT 'didit',
    "provider_session_id" TEXT NOT NULL,
    "workflow_id"         TEXT NOT NULL,
    "workflow_version"    INTEGER NOT NULL,
    "provider_status"     TEXT NOT NULL,
    "document_ok"         BOOLEAN,
    "liveness_ok"         BOOLEAN,
    "face_match_ok"       BOOLEAN,
    "aml_ok"              BOOLEAN,
    "is_adult"            BOOLEAN,
    "name_matches"        BOOLEAN,
    "warnings"            TEXT[] DEFAULT ARRAY[]::TEXT[],
    "decision_reason"     TEXT,
    "created_at"          TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at"          TIMESTAMPTZ(6),
    "decided_at"          TIMESTAMPTZ(6),

    CONSTRAINT "verification_session_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "verification_session_workflow_version_check" CHECK ("workflow_version" > 0)
);

-- La clé d'idempotence du webhook : un même `session_id` prestataire ne crée
-- jamais deux tentatives.
CREATE UNIQUE INDEX "verification_session_provider_session_id_key"
  ON "verification_session"("provider_session_id");
CREATE INDEX "verification_session_request_id_created_at_idx"
  ON "verification_session"("request_id", "created_at");
-- Le balayage de réconciliation (§7) cherche les tentatives non finales.
CREATE INDEX "verification_session_provider_status_created_at_idx"
  ON "verification_session"("provider_status", "created_at");

-- ── Invariant 2 : une seule tentative approuvée par dossier ─────────────────
--
-- Index unique PARTIEL — Prisma ne sait pas l'écrire dans le schéma, il vit
-- donc ici seulement. Deux travailleurs qui promeuvent la même boutique en
-- parallèle : le second se heurte à la base, pas à un `if` de l'application.
-- Les tentatives `Declined` ou `Expired`, elles, s'empilent librement.
CREATE UNIQUE INDEX "verification_session_one_approved_per_request_key"
  ON "verification_session"("request_id")
  WHERE "provider_status" = 'Approved';

ALTER TABLE "verification_session" ADD CONSTRAINT "verification_session_request_id_fkey"
  FOREIGN KEY ("request_id") REFERENCES "verification_request"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── identity_fingerprint : l'anti-redépôt (§3.3, D4) ────────────────────────
--
-- La clé primaire EST l'empreinte : une pièce appartient à un compte et à un
-- seul (invariant 4).

CREATE TABLE "identity_fingerprint" (
    "fingerprint"   TEXT NOT NULL,
    "user_id"       UUID NOT NULL,
    "first_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "identity_fingerprint_pkey" PRIMARY KEY ("fingerprint"),
    -- HMAC-SHA256 en hexadécimal minuscule : 64 caractères, rien d'autre.
    -- C'est D3 tenu par la base : un numéro de CIN écrit EN CLAIR par erreur
    -- (12 chiffres) est refusé à l'insertion, pas à la relecture de code.
    CONSTRAINT "identity_fingerprint_fingerprint_check" CHECK ("fingerprint" ~ '^[0-9a-f]{64}$')
);

CREATE INDEX "identity_fingerprint_user_id_idx" ON "identity_fingerprint"("user_id");

ALTER TABLE "identity_fingerprint" ADD CONSTRAINT "identity_fingerprint_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "app_user"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── identity_document disparaît (§3.4) ──────────────────────────────────────
--
-- Aucune donnée à reprendre : aucun client n'a jamais déposé de pièce, et ce
-- que la table portait (des URL de fichiers chiffrés) n'a plus de sens dans un
-- monde où le prestataire détient les images.

DROP TABLE "identity_document";
DROP TYPE "identity_document_type";

-- ── LE PIÈGE : les droits des tables nouvelles ──────────────────────────────
--
-- La migration `socle` pose ALTER DEFAULT PRIVILEGES, qui accorde SELECT,
-- INSERT, UPDATE, DELETE à jp_app sur TOUTE TABLE FUTURE. Troisième fois que
-- le piège se présente (`ecriture_financiere`, `access_token`).
--
-- identity_fingerprint : une empreinte effaçable, c'est R-V6 contournable en
-- une requête — un mineur refusé redépose sous un autre compte et passe. Elle
-- naît, et ne bouge plus.
--
-- verification_session : UPDATE reste permis, les verdicts s'écrivent après
-- coup. DELETE non : la tentative est la seule trace de la décision, il n'y a
-- pas de décideur humain (DP-05).

REVOKE UPDATE, DELETE ON "identity_fingerprint" FROM jp_app;
REVOKE DELETE ON "verification_session" FROM jp_app;

COMMENT ON TABLE "identity_fingerprint" IS
  'Anti-redepot (F0.6, D4) : HMAC-SHA256 du couple (etat emetteur, numero de piece). Jamais le numero en clair. '
  'Ne JAMAIS accorder UPDATE ni DELETE a jp_app : une empreinte effacable rend R-V6 contournable.';

COMMENT ON TABLE "verification_session" IS
  'Une tentative chez le prestataire (F0.6). provider_status est le texte brut du prestataire (D10). '
  'Aucune donnee extraite de la piece, aucune URL de session (D3). Ne JAMAIS accorder DELETE a jp_app.';

COMMIT;

-- ── Marche arrière ──────────────────────────────────────────────────────────
--
-- Prisma ne joue pas de migration descendante. Pour revenir en arrière à la
-- main, dans une base sans dossier F0.6 :
--
--   BEGIN;
--   DROP TABLE "identity_fingerprint";
--   DROP TABLE "verification_session";
--   ALTER TABLE "verification_request"
--     DROP CONSTRAINT "verification_request_final_refusal_check",
--     DROP COLUMN "final_refusal",
--     DROP COLUMN "declared_holder_name",
--     DROP COLUMN "declared_msisdn";
--   CREATE TYPE "identity_document_type" AS ENUM ('cin_recto', 'cin_verso', 'selfie', 'nif_stat');
--   -- puis recréer identity_document depuis 20260831132435_boutique_et_documents
--   -- et l'étape d'anglicisation qui l'a renommée.
--   DELETE FROM "_prisma_migrations" WHERE migration_name = '20260918000000_f0_6_verification_boutique';
--   COMMIT;
--
-- Les renommages de contraintes ne sont pas défaits : ils ne changent rien au
-- comportement.
