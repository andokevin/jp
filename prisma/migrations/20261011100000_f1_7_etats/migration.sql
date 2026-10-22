-- F1.7 — états d'un article, catégories de référence (issue #53).
-- Spec : docs/specs/F1.7-etats-article.md (RE-1, RE-4, D2, D3, D4).

-- ── D3 — la première mise en ligne ──────────────────────────────────────────
ALTER TABLE "article" ADD COLUMN "published_at" TIMESTAMPTZ(6);

-- Publié ⇒ daté : un article en ligne ou masqué a été mis en ligne une fois.
ALTER TABLE "article"
  ADD CONSTRAINT "article_publie_date"
  CHECK ("status" = 'draft' OR "published_at" IS NOT NULL);

-- D2 — « épuisé » est calculé sur le disponible, jamais écrit. La valeur reste
-- dans l'énumération (la retirer réécrirait la table) ; la base refuse de
-- l'écrire.
ALTER TABLE "article"
  ADD CONSTRAINT "article_epuise_calcule"
  CHECK ("status" <> 'sold_out');

-- RE-4 — une date posée ne se réécrit jamais, pas même par erreur : la vitrine
-- trie par elle (F1.11).
CREATE FUNCTION "article_date_publication_immuable"() RETURNS trigger AS $$
BEGIN
  IF OLD."published_at" IS NOT NULL
     AND NEW."published_at" IS DISTINCT FROM OLD."published_at" THEN
    RAISE EXCEPTION 'article.published_at est immuable une fois posée (F1.7, RE-4)'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "article_date_publication"
  BEFORE UPDATE OF "published_at" ON "article"
  FOR EACH ROW EXECUTE FUNCTION "article_date_publication_immuable"();

-- ── D4 — les catégories de référence ───────────────────────────────────────
-- La table est vide : aucune migration ni aucun seed n'y a encore écrit. Le
-- seed y pose `category.CATEGORIES` du contrat.
ALTER TABLE "category" ADD COLUMN "universe_key" TEXT NOT NULL;
ALTER TABLE "category" ADD COLUMN "name_mg" TEXT NOT NULL;

ALTER TABLE "category"
  ADD CONSTRAINT "category_universe_key_fkey"
  FOREIGN KEY ("universe_key") REFERENCES "universe"("key")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "category_universe_key_parent_id_position_idx"
  ON "category" ("universe_key", "parent_id", "position");
