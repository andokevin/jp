-- F5.9 — délai affiché avant l'achat (docs/specs/F5.9-delai-avant-achat.md, D1, D3).

-- RD-1, D3 — le nombre d'expéditions derrière la moyenne mesurée.
ALTER TABLE "shop" ADD COLUMN "shipping_delay_sample" INTEGER NOT NULL DEFAULT 0;
-- RD-2 — le délai que la boutique annonce elle-même, faute d'historique.
ALTER TABLE "shop" ADD COLUMN "declared_shipping_days" INTEGER;

ALTER TABLE "shop" ADD CONSTRAINT "shop_delai_mesure"
  CHECK ("shipping_delay_sample" >= 0
     AND ("average_shipping_delay" IS NULL
          OR ("average_shipping_delay" >= 0 AND "shipping_delay_sample" >= 3)));
ALTER TABLE "shop" ADD CONSTRAINT "shop_delai_declare"
  CHECK ("declared_shipping_days" IS NULL OR "declared_shipping_days" BETWEEN 1 AND 14);

-- RD-4 — la promesse faite à l'achat, figée.
ALTER TABLE "sales_order" ADD COLUMN "announced_shipping_days" INTEGER;
ALTER TABLE "sales_order" ADD COLUMN "announced_delivery_by" DATE;
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_annonce"
  CHECK ("announced_shipping_days" IS NULL OR "announced_shipping_days" >= 1);
