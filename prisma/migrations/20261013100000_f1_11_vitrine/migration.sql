-- F1.11 — vitrine publique de la boutique (issue #65).
-- Spec : docs/specs/F1.11-vitrine.md §2 RV-3, RV-4, §3 D3, D4, D6.

-- D3 — « À propos » : la présentation de la boutique, 500 caractères au plus.
ALTER TABLE "shop" ADD COLUMN "description" TEXT;
ALTER TABLE "shop" ADD CONSTRAINT "shop_description_longueur"
  CHECK ("description" IS NULL OR char_length("description") <= 500);

-- RV-3 — `/boutiques/:ref` lit un identifiant OU un slug : un slug qui a la
-- forme d'un uuid serait pris pour un identifiant, et la boutique deviendrait
-- injoignable par son lien. `slugDe` peut en produire un (une boutique
-- nommée comme un uuid) ; la base le refuse, le service ajoute un suffixe.
-- Revue — une boutique existante qui aurait déjà un tel slug est préfixée
-- d'abord, sinon le CHECK échouerait à la migration. Son ancien lien casse :
-- il était déjà injoignable par `/boutiques/:ref` (lu comme un identifiant).
UPDATE "shop" SET "slug" = 'b-' || "slug"
 WHERE "slug" ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
ALTER TABLE "shop" ADD CONSTRAINT "shop_slug_pas_uuid"
  CHECK ("slug" !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');

-- RV-4, D4 — la grille de la vitrine, la page la plus lue : les articles en
-- ligne d'une boutique, les plus récemment publiés d'abord. Partiel : les
-- brouillons et masqués n'y entrent jamais.
CREATE INDEX "article_vitrine_idx" ON "article" ("shop_id", "published_at" DESC, "id" DESC)
  WHERE "status" = 'online' AND "deleted_at" IS NULL;

-- D6 — l'unité du délai d'expédition moyen, jusqu'ici non écrite.
COMMENT ON COLUMN "shop"."average_shipping_delay" IS
  'Délai moyen entre paiement et expédition, en HEURES. Dénormalisé, tâche quotidienne (F5.9).';
