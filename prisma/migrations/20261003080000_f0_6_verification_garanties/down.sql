-- Inverse de 20261003080000_f0_6_verification_garanties/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261003080000_f0_6_verification_garanties';
BEGIN;

DROP TRIGGER "verification_request_refus_definitif" ON "verification_request";
DROP FUNCTION "verification_request_refus_definitif_fige"();

DROP TRIGGER "verification_session_decision_definitive" ON "verification_session";
DROP FUNCTION "verification_session_finale_figee"();

ALTER TABLE "verification_session"
  DROP CONSTRAINT "verification_session_decided_iff_final_check",
  ALTER COLUMN "warnings" DROP NOT NULL,
  DROP COLUMN "last_checked_at";

CREATE UNIQUE INDEX "verification_session_one_approved_per_request_key"
  ON "verification_session"("request_id")
  WHERE "provider_status" = 'Approved';

COMMIT;
