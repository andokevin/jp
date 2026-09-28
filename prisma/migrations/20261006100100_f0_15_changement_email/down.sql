-- Inverse de 20261006100100_f0_15_changement_email/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261006100100_f0_15_changement_email';
BEGIN;
CREATE OR REPLACE FUNCTION "shop_msisdn_gele_pendant_recuperation"() RETURNS trigger AS $$
BEGIN
  IF NEW."mobile_money_msisdn" IS NOT NULL
     AND (NEW."mobile_money_msisdn" IS DISTINCT FROM OLD."mobile_money_msisdn"
          OR NEW."user_id" IS DISTINCT FROM OLD."user_id")
     AND EXISTS (
       SELECT 1 FROM "password_recovery_request"
       WHERE "target_user_id" IN (OLD."user_id", NEW."user_id")
         AND ("state" = 'pending'
              OR ("state" = 'accepted' AND "answer_at" > now() - interval '72 hours'))
     ) THEN
    RAISE EXCEPTION 'Récupération de compte en cours (F0.3) : le numéro mobile money est gelé.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP INDEX "email_change_une_ouverte_par_compte";
DROP INDEX "email_change_ancienne_reservee_idx";
DROP INDEX "email_change_contest_token_key";
ALTER TABLE "email_change_request"
  DROP CONSTRAINT "email_change_adresses_distinctes",
  DROP CONSTRAINT "email_change_bascule_complete",
  DROP CONSTRAINT "email_change_contestation_datee",
  DROP COLUMN "old_email",
  DROP COLUMN "completed_at",
  DROP COLUMN "contest_token_hash",
  DROP COLUMN "contest_expires_at",
  DROP COLUMN "contested_at",
  ALTER COLUMN "step" SET DEFAULT 'old_verified';
-- Échoue s'il existe des demandes sans nouvelle adresse : voulu.
ALTER TABLE "email_change_request" ALTER COLUMN "new_email" SET NOT NULL;
COMMIT;
