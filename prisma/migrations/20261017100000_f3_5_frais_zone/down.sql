-- Inverse de 20261017100000_f3_5_frais_zone/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261017100000_f3_5_frais_zone';
BEGIN;
GRANT INSERT, UPDATE, DELETE ON "delivery_zone" TO jp_app;
-- Les zones semées partent si aucun tarif ne les cite (sinon RESTRICT refuse).
DELETE FROM "delivery_zone" WHERE "id" IN (
  '01920000-0000-7000-8000-00000000d001',
  '01920000-0000-7000-8000-00000000d002',
  '01920000-0000-7000-8000-00000000d003');
ALTER TABLE "delivery_rate" DROP CONSTRAINT "delivery_rate_montant";
DROP INDEX "delivery_zone_un_repli";
ALTER TABLE "delivery_zone" DROP CONSTRAINT "delivery_zone_delai";
ALTER TABLE "delivery_zone" DROP CONSTRAINT "delivery_zone_quartiers_tableau";
ALTER TABLE "delivery_zone" DROP COLUMN "is_fallback", DROP COLUMN "position";
COMMIT;
