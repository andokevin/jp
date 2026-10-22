-- Inverse de 20261027100000_f6_1_avis/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261027100000_f6_1_avis';
ALTER TABLE "review" DROP CONSTRAINT "review_texte";
