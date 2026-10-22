-- Inverse de 20261013100000_f1_11_vitrine/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261013100000_f1_11_vitrine';
-- Les descriptions saisies sont perdues. Les slugs préfixés « b- » par la
-- migration le restent (rien ne distingue un « b- » ajouté d'un « b- » choisi).
BEGIN;
COMMENT ON COLUMN "shop"."average_shipping_delay" IS NULL;
DROP INDEX "article_vitrine_idx";
ALTER TABLE "shop" DROP CONSTRAINT "shop_slug_pas_uuid";
ALTER TABLE "shop" DROP CONSTRAINT "shop_description_longueur";
ALTER TABLE "shop" DROP COLUMN "description";
COMMIT;
