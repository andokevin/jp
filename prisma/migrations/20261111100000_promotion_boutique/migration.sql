-- V2-10 — la promotion boutique (F7.22, F7.8, F7.23, F7.26)
--
-- La table `promotion` existe depuis la conception (R-U1) ; on la complète.

-- La livraison offerte n'a pas de valeur (0), mais peut avoir un minimum.
ALTER TABLE "promotion" DROP CONSTRAINT "promotion_valeur_positive";
ALTER TABLE "promotion" ADD CONSTRAINT "promotion_valeur"
  CHECK (("type" = 'free_shipping' AND "value" = 0) OR ("type" <> 'free_shipping' AND "value" > 0));
ALTER TABLE "promotion" ADD COLUMN "min_order_ariary" INTEGER;
ALTER TABLE "promotion" ADD CONSTRAINT "promotion_minimum"
  CHECK ("min_order_ariary" IS NULL OR ("type" = 'free_shipping' AND "min_order_ariary" >= 0));
-- La livraison porte sur la commande entière : toute la boutique.
ALTER TABLE "promotion" ADD CONSTRAINT "promotion_livraison_boutique"
  CHECK ("type" <> 'free_shipping' OR "scope" = 'shop');
ALTER TABLE "promotion" ADD CONSTRAINT "promotion_categorie"
  CHECK ("scope" <> 'category' OR "category_id" IS NOT NULL);
-- Un pourcentage reste un pourcentage (R-U12 : jamais un prix nul).
ALTER TABLE "promotion" ADD CONSTRAINT "promotion_pourcentage"
  CHECK ("type" <> 'percentage' OR "value" <= 90);

-- Le travailleur ne lit que ce qui doit démarrer ou finir.
CREATE INDEX "promotion_a_demarrer" ON "promotion" ("starts_at") WHERE "status" = 'scheduled';
CREATE INDEX "promotion_a_finir" ON "promotion" ("ends_at") WHERE "status" = 'active';

-- Quelle promotion boutique a posé le prix barré d'un article ; `NULL` pour
-- une promotion d'article (F1.9) ou hors promotion. Une promotion arrêtée
-- ne rend que les prix qu'elle a posés.
ALTER TABLE "article" ADD COLUMN "promotion_id" UUID
  REFERENCES "promotion"("id") ON DELETE SET NULL;
ALTER TABLE "article" ADD CONSTRAINT "article_promotion_avec_prix_barre"
  CHECK ("promotion_id" IS NULL OR "original_price_ariary" IS NOT NULL);
CREATE INDEX "article_promotion" ON "article" ("promotion_id") WHERE "promotion_id" IS NOT NULL;
