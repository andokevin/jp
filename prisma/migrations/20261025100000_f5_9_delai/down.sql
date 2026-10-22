-- Inverse de 20261025100000_f5_9_delai/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261025100000_f5_9_delai';
BEGIN;
ALTER TABLE "sales_order" DROP CONSTRAINT "sales_order_annonce";
ALTER TABLE "sales_order" DROP COLUMN "announced_delivery_by", DROP COLUMN "announced_shipping_days";
ALTER TABLE "shop" DROP CONSTRAINT "shop_delai_declare";
ALTER TABLE "shop" DROP CONSTRAINT "shop_delai_mesure";
ALTER TABLE "shop" DROP COLUMN "declared_shipping_days", DROP COLUMN "shipping_delay_sample";
COMMIT;
