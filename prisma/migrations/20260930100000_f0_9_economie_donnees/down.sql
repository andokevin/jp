-- Inverse de 20260930100000_f0_9_economie_donnees/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20260930100000_f0_9_economie_donnees';
ALTER TABLE "app_user" DROP COLUMN "data_saver";
