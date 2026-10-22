-- Inverse de 20261023100000_f5_2_expedition/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261023100000_f5_2_expedition';
BEGIN;
DROP INDEX "shipment_a_expedier";
ALTER TABLE "shipment" DROP CONSTRAINT "shipment_moyen_declare";
GRANT UPDATE ON "shipment_event" TO jp_app;
COMMIT;
