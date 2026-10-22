-- Inverse de 20261021100000_f4_1_paiement/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261021100000_f4_1_paiement';
-- ⚠ Échoue s'il existe un paiement sans moyen (NULL) : les annuler d'abord.
BEGIN;
UPDATE "setting" SET "value" = '900'
 WHERE "key" = 'duree_max_suspension_s' AND "value" = '3900';
ALTER TABLE "payment" DROP CONSTRAINT "payment_confirme_complet";
ALTER TABLE "payment" DROP CONSTRAINT "payment_lien_complet";
DROP INDEX "payment_merchant_reference_key";
ALTER TABLE "payment"
  DROP COLUMN "link_expires_at",
  DROP COLUMN "link_url",
  DROP COLUMN "notification_token_hash",
  DROP COLUMN "merchant_reference",
  DROP COLUMN "provider";
ALTER TABLE "payment" ALTER COLUMN "method" SET NOT NULL;
COMMIT;
