-- F1.1 — créer un article (issue #37). Spec : docs/specs/F1.1-article.md §3.

-- ── D3 — les photos d'un article ─────────────────────────────────────────
-- Une photo arrive AVANT son article (D2) : elle appartient d'abord à la
-- boutique qui l'a envoyée, sans article ni position, puis y est rattachée
-- par la création, dans la même transaction.

-- La cible de la clé étrangère composée ci-dessous. Unique par construction
-- (`id` l'est déjà) ; elle n'existe que pour que la base PUISSE refuser une
-- photo posée sur l'article d'une autre boutique.
ALTER TABLE "article" ADD CONSTRAINT "article_id_shop_id_key" UNIQUE ("id", "shop_id");

CREATE TABLE "article_photo" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "article_id" UUID,
    -- 0 à 7, l'ordre de la fiche (RA-5). NULL tant que non rattachée.
    "position" SMALLINT,
    -- Le préfixe des trois fichiers dans le stockage (D4) ; jamais une URL :
    -- l'adresse publique change avec le stockage, la clé non.
    "storage_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

    CONSTRAINT "article_photo_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "article_photo" ADD CONSTRAINT "article_photo_shop_id_fkey"
  FOREIGN KEY ("shop_id") REFERENCES "shop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- D3 — la base elle-même refuse la photo d'une boutique sur l'article d'une
-- autre : la paire (article, boutique) doit exister telle quelle.
ALTER TABLE "article_photo" ADD CONSTRAINT "article_photo_article_shop_fkey"
  FOREIGN KEY ("article_id", "shop_id") REFERENCES "article"("id", "shop_id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Rattachée a une position, non rattachée n'en a pas : les deux, ou aucun.
ALTER TABLE "article_photo" ADD CONSTRAINT "article_photo_rattachement_complet"
  CHECK (("article_id" IS NULL) = ("position" IS NULL));

ALTER TABLE "article_photo" ADD CONSTRAINT "article_photo_position_bornee"
  CHECK ("position" IS NULL OR "position" BETWEEN 0 AND 7);

-- Une position par article. DIFFÉRÉE : réordonner les photos d'une fiche
-- échange des positions, et l'état intermédiaire d'un échange a deux photos
-- à la même place. La règle est vérifiée à la validation de la transaction.
ALTER TABLE "article_photo" ADD CONSTRAINT "article_photo_article_position_key"
  UNIQUE ("article_id", "position") DEFERRABLE INITIALLY DEFERRED;

-- « Les photos non rattachées de ma boutique », lu à chaque création.
CREATE INDEX "article_photo_shop_id_idx" ON "article_photo"("shop_id") WHERE "article_id" IS NULL;

-- ── D6 — le stock ne s'explique que par ses mouvements ────────────────────
-- Un mouvement ne se corrige que par un autre mouvement : le rôle applicatif
-- ne peut plus ni le modifier, ni l'effacer.
REVOKE UPDATE, DELETE ON "stock_movement" FROM jp_app;
