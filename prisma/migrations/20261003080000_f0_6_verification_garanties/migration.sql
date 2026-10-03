-- ═══════════════════════════════════════════════════════════════════════════
-- F0.6 — les garanties que réclame le backend
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Spécification : docs/specs/F0.6-verification-technique.md §2, §6.3, §7.
--
-- La migration précédente (20260918000000) pose les tables. Celle-ci ajoute ce
-- que le travailleur de décision et la réconciliation supposent : une date de
-- dernière lecture, et l'invariant 3 — « un état final ne se quitte pas » —
-- tenu par la base plutôt que par la seule discipline du code.
--
-- Réversible : l'inverse exact est dans `down.sql`, à côté (Prisma ne joue que
-- `migration.sql`).

BEGIN;

-- ── 1. La dernière lecture (§7) ─────────────────────────────────────────────
--
-- La réconciliation relit `GET /decision/` pour les tentatives non finales
-- créées il y a plus de quinze minutes — mais pas celles lues il y a moins de
-- dix. Sans cette colonne, chaque balayage relirait toutes les tentatives en
-- souffrance, et un prestataire lent recevrait la même rafale toutes les dix
-- minutes.

ALTER TABLE "verification_session" ADD COLUMN "last_checked_at" TIMESTAMPTZ(6);

-- `warnings` a été créée sans NOT NULL. Le code ne lit jamais `NULL` comme
-- « aucun avertissement » : le défaut `ARRAY[]` suffit à l'écriture, la
-- contrainte rend la lecture sûre.
UPDATE "verification_session" SET "warnings" = ARRAY[]::TEXT[] WHERE "warnings" IS NULL;
ALTER TABLE "verification_session" ALTER COLUMN "warnings" SET NOT NULL;

-- ── 1 bis. L'index « une seule Approved par dossier » part ──────────────────
--
-- Posé par la migration précédente, il était faux. `provider_status` RECOPIE
-- le statut du prestataire, et le prestataire a le droit d'approuver deux
-- sessions d'un même dossier : une tentative A abandonnée puis approuvée en
-- retard, et la tentative B qui l'a remplacée. Le code enregistre A
-- (`sans-effet`) puis conclut sur B — et l'index faisait échouer B. Le
-- travailleur réessayait cinq fois, et la boutique restait `pending` alors
-- qu'elle était approuvée.
--
-- On ne pose pas d'unicité sur une colonne qui recopie un tiers. L'invariant 2
-- est tenu par la règle « seule la dernière tentative conclut le dossier » et
-- par le compare-and-swap (§6.3).

DROP INDEX "verification_session_one_approved_per_request_key";

-- ── 2. Décidée ⇔ finale ─────────────────────────────────────────────────────
--
-- C'est la condition du compare-and-swap (§6.3) : `decided_at IS NULL` doit
-- vouloir dire EXACTEMENT « verdict pas encore rendu ». Une tentative
-- `Approved` sans date serait promue deux fois ; une tentative datée mais non
-- finale ne serait jamais relue par la réconciliation.

ALTER TABLE "verification_session"
  ADD CONSTRAINT "verification_session_decided_iff_final_check"
  CHECK (("decided_at" IS NOT NULL) = ("provider_status" IN ('Approved', 'Declined')));

-- ── 3. Une tentative décidée est figée (invariant 3) ────────────────────────
--
-- Le compare-and-swap de l'application le garantit déjà ; le déclencheur le
-- garantit contre TOUT `UPDATE`, y compris celui écrit à la main un jour
-- d'incident. Il vaut pour tous les rôles, propriétaire compris — un REVOKE ne
-- vaudrait que pour jp_app.
--
-- CONTRAT POUR LE CODE : tout `UPDATE verification_session` porte
-- `AND decided_at IS NULL`. Un déclencheur BEFORE UPDATE ne s'exécute que sur
-- les lignes retenues par le WHERE : avec ce filtre, un rejeu tardif touche
-- zéro ligne ; sans lui, il lève une exception et la tâche est rejouée en
-- boucle.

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

-- ── 4. Un dossier fermé pour minorité ne se rouvre pas (R-V6) ───────────────
--
-- Pour un nouveau dépôt sur le MÊME compte, l'empreinte ne protège rien : elle
-- appartient déjà à ce compte. `final_refusal` est donc le seul verrou, et
-- `SET final_refusal = false, state = 'pending'` le lèverait en une requête.

CREATE OR REPLACE FUNCTION "verification_request_refus_definitif_fige"() RETURNS trigger AS $$
BEGIN
  IF OLD."final_refusal" THEN
    RAISE EXCEPTION
      'Dossier de verification ferme definitivement (R-V6), il ne se modifie plus.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "verification_request_refus_definitif"
  BEFORE UPDATE ON "verification_request"
  FOR EACH ROW EXECUTE FUNCTION "verification_request_refus_definitif_fige"();

COMMIT;
