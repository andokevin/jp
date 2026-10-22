-- Inverse de 20261026100000_f6_3_signalement/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261026100000_f6_3_signalement';
BEGIN;
GRANT UPDATE ON "dispute_message" TO jp_app;
ALTER TABLE "dispute_message" DROP CONSTRAINT "dispute_message_texte";
ALTER TABLE "dispute_message" DROP CONSTRAINT "dispute_message_kind";
ALTER TABLE "dispute_message" DROP COLUMN "kind";
ALTER TABLE "order_dispute" DROP CONSTRAINT "order_dispute_resolu_date";
DROP INDEX "order_dispute_un_ouvert";
DROP INDEX "order_dispute_par_boutique";
ALTER TABLE "order_dispute" DROP CONSTRAINT "order_dispute_shop_id_fkey";
ALTER TABLE "order_dispute" DROP COLUMN "shop_id";
COMMIT;
