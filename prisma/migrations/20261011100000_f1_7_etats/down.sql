-- Inverse de 20261011100000_f1_7_etats/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261011100000_f1_7_etats';
DROP INDEX "category_universe_key_parent_id_position_idx";
ALTER TABLE "category" DROP CONSTRAINT "category_universe_key_fkey";
ALTER TABLE "category" DROP COLUMN "name_mg";
ALTER TABLE "category" DROP COLUMN "universe_key";
DROP TRIGGER "article_date_publication" ON "article";
DROP FUNCTION "article_date_publication_immuable"();
ALTER TABLE "article" DROP CONSTRAINT "article_epuise_calcule";
ALTER TABLE "article" DROP CONSTRAINT "article_publie_date";
ALTER TABLE "article" DROP COLUMN "published_at";
