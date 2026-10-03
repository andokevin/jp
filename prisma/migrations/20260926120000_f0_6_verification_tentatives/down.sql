-- Inverse de 20260926120000_f0_6_verification_tentatives/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20260926120000_f0_6_verification_tentatives';
-- Perd les tentatives et les empreintes : à ne faire qu'avant la mise en service.
BEGIN;

DROP TABLE "identity_fingerprint";

DROP TRIGGER "verification_session_decision_definitive" ON "verification_session";
DROP FUNCTION "verification_session_finale_figee"();
DROP TABLE "verification_session";

DROP TRIGGER "verification_request_refus_definitif" ON "verification_request";
DROP FUNCTION "verification_request_refus_definitif_fige"();

ALTER TABLE "verification_request"
  DROP CONSTRAINT "verification_request_refus_definitif_est_un_refus",
  DROP COLUMN "definitive_refusal",
  DROP COLUMN "declared_holder_name",
  DROP COLUMN "declared_msisdn";

COMMIT;
