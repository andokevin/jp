-- V2-12 — les promotions ciblées par palier (F7.24) et les codes personnels (F7.9)

-- Qui paie quelle remise. `discount` reste la somme des remises d'articles
-- (une par ligne, R-U7) et du code personnel ; `shop_discount` en est la
-- part payée par la boutique (offre de palier, code). Le reste — la
-- réduction de parrainage — est payé par JP. Le CHECK du total ne change pas.
ALTER TABLE "sales_order" ADD COLUMN "shop_discount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_remise_boutique"
  CHECK ("shop_discount" >= 0 AND "shop_discount" <= "discount");

-- La livraison offerte vaut pour tout le monde : elle porte sur la commande,
-- pas sur une personne.
ALTER TABLE "promotion" ADD CONSTRAINT "promotion_livraison_pour_toutes"
  CHECK ("type" <> 'free_shipping' OR "audience" = 'everyone');

-- Les offres ciblées en cours d'une boutique, et les codes d'une cliente.
CREATE INDEX "promotion_ciblees" ON "promotion" ("shop_id", "audience")
  WHERE "status" = 'active' AND "audience" <> 'everyone';
CREATE INDEX "promotion_beneficiary_cliente" ON "promotion_beneficiary" ("user_id");

-- Un code envoyé ne s'efface pas : il dit le geste fait (R-U6).
REVOKE DELETE ON "promotion_beneficiary" FROM jp_app;
