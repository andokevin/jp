-- Inverse de 20261009100000_f1_2_variantes/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261009100000_f1_2_variantes';
ALTER TABLE "variant" DROP CONSTRAINT "variant_couleur_longueur";
ALTER TABLE "variant" DROP CONSTRAINT "variant_taille_longueur";
ALTER TABLE "variant" DROP CONSTRAINT "variant_archivee_vide";
ALTER TABLE "variant" DROP COLUMN "archived_at";
