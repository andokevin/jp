-- Inverse de 20261022100000_f3_8_annulation/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261022100000_f3_8_annulation';
BEGIN;
DROP INDEX "sales_order_cancelled_by_idx";
ALTER TABLE "sales_order" DROP CONSTRAINT "sales_order_annulation_complete";
ALTER TABLE "sales_order" DROP CONSTRAINT "sales_order_annule_par";
ALTER TABLE "sales_order"
  DROP COLUMN "cancel_note",
  DROP COLUMN "cancel_reason",
  DROP COLUMN "cancelled_by",
  DROP COLUMN "cancelled_at";
COMMIT;
