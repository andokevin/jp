-- Inverse de 20261015100000_f1_18_fiche_enrichie/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261015100000_f1_18_fiche_enrichie';
BEGIN;
DROP TRIGGER article_a_mesures ON "article";
DROP FUNCTION article_a_mesures();
ALTER TABLE "article" DROP CONSTRAINT "article_mesures_forme";
COMMIT;
