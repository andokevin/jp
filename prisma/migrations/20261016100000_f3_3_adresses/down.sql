-- Inverse de 20261016100000_f3_3_adresses/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261016100000_f3_3_adresses';
BEGIN;
COMMENT ON TABLE "address" IS NULL;
GRANT DELETE ON "address" TO jp_app;
DROP INDEX "address_carnet_idx";
ALTER TABLE "address" DROP CONSTRAINT "address_telephone_forme";
ALTER TABLE "address" DROP CONSTRAINT "address_reperes_longueur";
ALTER TABLE "address" DROP CONSTRAINT "address_quartier_longueur";
ALTER TABLE "address" DROP CONSTRAINT "address_libelle_longueur";
COMMIT;
