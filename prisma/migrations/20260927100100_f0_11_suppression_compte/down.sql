-- Inverse de 20260927100100_f0_11_suppression_compte/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name IN
--     ('20260927100100_f0_11_suppression_compte', '20260927100000_f0_11_statut_desactive');
-- La valeur 'deactivated' de user_status RESTE : PostgreSQL ne sait pas la
-- retirer. Elle est inerte sans les colonnes ; les comptes qui la portent
-- doivent repasser 'active' AVANT ce script (sinon le type reste utilisé).
BEGIN;

UPDATE "app_user" SET "status" = 'active' WHERE "status" = 'deactivated';

-- Le déclencheur F0.6, dans sa version d'origine.
CREATE OR REPLACE FUNCTION "verification_request_refus_definitif_fige"() RETURNS trigger AS $$
BEGIN
  IF OLD."definitive_refusal" THEN
    RAISE EXCEPTION
      'Dossier de verification ferme definitivement (R-V6), il ne se modifie plus.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP INDEX "app_user_deletion_requested_at_idx";
DROP TRIGGER "app_user_supprime_fige" ON "app_user";
DROP FUNCTION "app_user_suppression_definitive"();

ALTER TABLE "app_user"
  DROP CONSTRAINT "app_user_supprime_anonyme",
  DROP CONSTRAINT "app_user_desactive_date",
  DROP CONSTRAINT "app_user_suppression_sur_compte_inactif",
  DROP COLUMN "deleted_at",
  DROP COLUMN "deletion_requested_at",
  DROP COLUMN "deactivated_at";

COMMIT;
