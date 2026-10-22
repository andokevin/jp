-- F1.18 — fiche enrichie : état, mesures réelles, photos (issue #83).
-- Spec : docs/specs/F1.18-fiche-enrichie.md §2 RF-2, RF-3, §3 D3.
--
-- `clothing_condition`, `measurements` et `has_measurements` existent
-- (étapes 2a / 2b4). Personne ne les tenait : cette migration pose ce que
-- la base peut garantir. Les BORNES par gabarit restent applicatives
-- (`@jp/contracts/measure.ts`, D1) : elles dépendent de la catégorie, liste
-- de référence qui évoluera avec F1.4.

-- D3 — la forme : un objet, des points connus, des centimètres entiers
-- positifs (≤ 300, la plus large borne de la forme). Une écriture brute
-- qui glisserait un tableau, un texte ou une clé inventée est refusée.
ALTER TABLE "article" ADD CONSTRAINT "article_mesures_forme" CHECK (
  "measurements" IS NULL OR (
    jsonb_typeof("measurements") = 'object'
    AND ("measurements" - ARRAY['shoulders', 'chest', 'waist', 'hips', 'length']) = '{}'::jsonb
    AND NOT jsonb_path_exists(
      "measurements",
      -- `strict` (revue) : en mode `lax` par défaut, un filtre DÉROULE un
      -- tableau — `{"chest": [92]}` passerait, et `{"chest": []}` aussi.
      'strict $.* ? (@.type() != "number" || @ < 1 || @ > 300 || @ != @.floor())'
    )
  )
);

-- RF-3 — « mesuré » est calculé, jamais saisi : au moins un point posé.
CREATE FUNCTION article_a_mesures() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.has_measurements := NEW.measurements IS NOT NULL AND NEW.measurements <> '{}'::jsonb;
  RETURN NEW;
END;
$$;

CREATE TRIGGER article_a_mesures
  BEFORE INSERT OR UPDATE OF measurements, has_measurements ON "article"
  FOR EACH ROW EXECUTE FUNCTION article_a_mesures();

-- Reprise : les lignes existantes, recalculées une fois.
UPDATE "article"
   SET "has_measurements" = ("measurements" IS NOT NULL AND "measurements" <> '{}'::jsonb)
 WHERE "has_measurements" <> ("measurements" IS NOT NULL AND "measurements" <> '{}'::jsonb);
