-- Inverse de 20261018100000_f3_7_commande/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261018100000_f3_7_commande';
BEGIN;
ALTER TABLE "sales_order" DROP CONSTRAINT "sales_order_total_coherent";
DROP INDEX "order_line_reservation_id_idx";
ALTER TABLE "order_line" DROP CONSTRAINT "order_line_reservation_id_fkey";
ALTER TABLE "order_line" DROP COLUMN "reservation_id";
DROP SEQUENCE "sales_order_numero_seq";
COMMIT;
