-- V2-2 (F1.9) — la promotion portée par l'article.
--
-- `price_ariary` reste LE prix payé (R-U2) : panier, commande, recherche et
-- tri le lisent sans rien savoir des promotions. Pendant une promotion,
-- `original_price_ariary` garde le prix d'avant (le prix barré) et
-- `promo_ends_at` sa fin ; à la fin, le travailleur `fin-promotions` remet
-- le prix d'avant et efface les deux (R-U11).

-- La colonne existait sans usage ni fin : un prix barré sans fin ne peut
-- plus exister. Aucune ligne n'en porte ; l'effacement est une garde.
UPDATE "article" SET "original_price_ariary" = NULL WHERE "original_price_ariary" IS NOT NULL;

ALTER TABLE "article" ADD COLUMN "promo_ends_at" TIMESTAMPTZ(6);

-- Les deux vont ensemble : un prix barré a une fin, une fin a un prix barré.
ALTER TABLE "article" ADD CONSTRAINT "article_promo_complete"
  CHECK (("original_price_ariary" IS NULL) = ("promo_ends_at" IS NULL));

-- Le prix barré est plus haut que le prix payé : sinon ce n'est pas une remise.
ALTER TABLE "article" ADD CONSTRAINT "article_prix_barre_superieur"
  CHECK ("original_price_ariary" IS NULL OR "original_price_ariary" > "price_ariary");

-- Le balayage de fin de promotion ne lit que les articles en promotion.
CREATE INDEX "article_fin_promo" ON "article" ("promo_ends_at")
  WHERE "promo_ends_at" IS NOT NULL;
