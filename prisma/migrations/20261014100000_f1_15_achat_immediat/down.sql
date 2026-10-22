-- Inverse de 20261014100000_f1_15_achat_immediat/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261014100000_f1_15_achat_immediat';
BEGIN;
ALTER TABLE "article" RENAME COLUMN "direct_purchase_enabled" TO "live_purchase_enabled";
COMMIT;
