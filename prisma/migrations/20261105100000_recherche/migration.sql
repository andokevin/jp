-- V2-1 — la recherche (F8.2), les filtres (F8.3) et le tri (F8.4).
--
-- Le texte cherché est le nom, la marque et la description, en minuscules et
-- SANS ACCENTS : « robe ete » trouve « Robe d’été ». Les accents sont retirés
-- par `translate` (immuable) plutôt que par l'extension `unaccent`, qu'un
-- hébergeur peut refuser d'installer. La configuration `simple` ne
-- « racinise » pas : le malgache et le français cohabitent sans qu'un
-- dictionnaire tronque l'un des deux.
ALTER TABLE "article" ADD COLUMN "search_vector" tsvector GENERATED ALWAYS AS (
  to_tsvector('simple', lower(translate(
    coalesce("name", '') || ' ' || coalesce("brand", '') || ' ' || coalesce("description", ''),
    'àâäáãéèêëíìîïóòôöõúùûüçñÀÂÄÁÃÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÇÑ’''',
    'aaaaaeeeeiiiiooooouuuucnaaaaaeeeeiiiiooooouuuucn  '
  )))
) STORED;

CREATE INDEX "article_recherche" ON "article" USING GIN ("search_vector");

-- Le tri par prix, sur les seuls articles en ligne.
CREATE INDEX "article_en_ligne_prix" ON "article" ("price_ariary", "id")
  WHERE "status" = 'online' AND "deleted_at" IS NULL;
