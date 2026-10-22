-- F6.1 — avis vérifiés (docs/specs/F6.1-avis.md, D2).
-- La note (1 à 5), la réponse complète et l'interdiction d'effacer existent
-- depuis la migration f6 ; reste à borner le commentaire.
ALTER TABLE "review" ADD CONSTRAINT "review_texte"
  CHECK ("text" IS NULL OR char_length("text") BETWEEN 1 AND 1000);
