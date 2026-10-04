-- Inverse de 20261004100000_f0_8_langue_par_defaut/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261004100000_f0_8_langue_par_defaut';
ALTER TABLE "app_user" ALTER COLUMN "language" SET DEFAULT 'fr';
