-- Inverse de 20261008100000_f1_1_article/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261008100000_f1_1_article';
GRANT UPDATE, DELETE ON "stock_movement" TO jp_app;
DROP TABLE "article_photo";
ALTER TABLE "article" DROP CONSTRAINT "article_id_shop_id_key";
