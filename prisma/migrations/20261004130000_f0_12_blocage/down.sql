-- Inverse de 20261004130000_f0_12_blocage/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261004130000_f0_12_blocage';
BEGIN;
GRANT UPDATE ON "user_block" TO jp_app;
DROP INDEX "user_block_blocker_id_created_at_idx";
ALTER TABLE "user_block" DROP CONSTRAINT "user_block_pas_soi_meme";
ALTER TABLE "user_block" ALTER COLUMN "created_at" TYPE TIMESTAMPTZ(6);
COMMIT;
