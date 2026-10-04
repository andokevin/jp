-- Inverse de 20261004150100_f0_3_recuperation/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261004150100_f0_3_recuperation';
BEGIN;
DROP TRIGGER "shop_msisdn_gele" ON "shop";
DROP FUNCTION "shop_msisdn_gele_pendant_recuperation"();
DROP INDEX "recovery_refus_par_compte";
DROP INDEX "recovery_une_ouverte_par_compte";
ALTER TABLE "password_recovery_request"
  DROP CONSTRAINT "recovery_numero_format",
  DROP CONSTRAINT "recovery_adresses_distinctes",
  DROP CONSTRAINT "recovery_montant_positif",
  DROP CONSTRAINT "recovery_score_borne",
  DROP CONSTRAINT "recovery_confirmation_complete",
  DROP CONSTRAINT "recovery_refus_motive",
  DROP COLUMN "declared_first_name",
  DROP COLUMN "declared_last_order",
  DROP COLUMN "declared_amount",
  DROP COLUMN "declared_phone",
  DROP COLUMN "score",
  DROP COLUMN "points",
  DROP COLUMN "answer_at",
  DROP COLUMN "confirmed_at",
  DROP COLUMN "ip_address";
-- Échoue s'il existe des demandes sans compte visé : voulu.
ALTER TABLE "password_recovery_request" ALTER COLUMN "target_user_id" SET NOT NULL;
COMMIT;
