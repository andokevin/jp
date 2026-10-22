-- Inverse de 20261010100000_f1_6_stock/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261010100000_f1_6_stock';
DROP INDEX "variant_alerte_posee_idx";
DROP INDEX "variant_a_alerter_idx";
ALTER TABLE "variant" DROP CONSTRAINT "variant_seuil_borne";
ALTER TABLE "variant" DROP COLUMN "low_stock_alerted_at";
