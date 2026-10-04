-- F0.5 — le profil acheteur : tailles, pointure, morphologie, budget, styles,
-- couleurs et mesures, sur la table `buyer_profile` qui existe déjà (F0.4).
-- Spécification : docs/specs/F0.5-profil-acheteur.md §4.
--
-- Tout est facultatif : un profil vide est un profil valide. Les contraintes
-- ne disent pas « il faut », elles disent « si c'est là, c'est l'une de ces
-- valeurs ». Chaque liste fermée existe aussi dans `@jp/contracts`
-- (`profile.ts`) ; `profil-schema.test.ts` refuse que les deux divergent.
--
-- Inverse dans `down.sql`.
BEGIN;

-- 1. Cinq silhouettes (X, A, V, H, O). Un énuméré et non du texte : la liste
--    ne bougera pas avec le catalogue, contrairement aux tailles ou aux styles.
CREATE TYPE "morphology" AS ENUM (
  'hourglass',
  'pear',
  'inverted_triangle',
  'rectangle',
  'round'
);

-- 2. « Pas deux fois la même valeur » pour un tableau de texte. Une fonction,
--    parce qu'un CHECK n'accepte pas de sous-requête. IMMUTABLE : le résultat
--    ne dépend que de l'entrée, condition pour figurer dans un CHECK.
--    Un élément NULL compte dans count(*) mais pas dans count(DISTINCT) :
--    il est donc refusé lui aussi.
CREATE FUNCTION "text_array_sans_doublon"(valeurs text[]) RETURNS boolean
  LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
  AS $$ SELECT count(*) = count(DISTINCT v) FROM unnest(valeurs) AS v $$;

-- 3. Les colonnes. Les tailles en texte et non en énuméré : l'échelle vit dans
--    le contrat, et un énuméré exigerait une migration à chaque bande ajoutée
--    (spec §4). `styles` et `colors` jamais NULL : « aucun » est `{}`.
ALTER TABLE "buyer_profile"
  ADD COLUMN "top_size"    text,
  ADD COLUMN "bottom_size" text,
  ADD COLUMN "shoe_size"   smallint,
  ADD COLUMN "morphology"  "morphology",
  ADD COLUMN "budget_min"  integer,
  ADD COLUMN "budget_max"  integer,
  ADD COLUMN "styles"      text[] NOT NULL DEFAULT '{}',
  ADD COLUMN "colors"      text[] NOT NULL DEFAULT '{}',
  ADD COLUMN "chest_cm"    smallint,
  ADD COLUMN "waist_cm"    smallint,
  ADD COLUMN "hip_cm"      smallint;

-- 4. Les contraintes, une par règle : le nom de la contrainte violée dit
--    quelle règle l'a été. Une valeur NULL passe toujours un CHECK — c'est le
--    « facultatif ».
ALTER TABLE "buyer_profile"
  ADD CONSTRAINT "buyer_profile_taille_haut_connue"
    CHECK ("top_size" IN ('XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL')),
  ADD CONSTRAINT "buyer_profile_taille_bas_connue"
    CHECK ("bottom_size" IN ('XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL')),
  ADD CONSTRAINT "buyer_profile_pointure_bornee"
    CHECK ("shoe_size" BETWEEN 34 AND 48),
  -- Une fourchette a deux bornes : « à partir de 20 000 » sans maximum n'est
  -- pas une tranche que l'écran propose.
  ADD CONSTRAINT "buyer_profile_budget_complet"
    CHECK (("budget_min" IS NULL) = ("budget_max" IS NULL)),
  ADD CONSTRAINT "buyer_profile_budget_borne"
    CHECK ("budget_min" >= 0 AND "budget_min" <= "budget_max" AND "budget_max" <= 10000000),
  ADD CONSTRAINT "buyer_profile_styles_connus"
    CHECK ("styles" <@ ARRAY['classique', 'moderne', 'wax', 'sport', 'soiree', 'traditionnel']::text[]),
  ADD CONSTRAINT "buyer_profile_styles_max_6"
    CHECK (cardinality("styles") <= 6),
  ADD CONSTRAINT "buyer_profile_styles_sans_doublon"
    CHECK (text_array_sans_doublon("styles")),
  ADD CONSTRAINT "buyer_profile_couleurs_connues"
    CHECK ("colors" <@ ARRAY['noir', 'blanc', 'gris', 'beige', 'marron', 'rouge', 'rose', 'orange', 'jaune', 'vert', 'bleu', 'violet']::text[]),
  ADD CONSTRAINT "buyer_profile_couleurs_max_5"
    CHECK (cardinality("colors") <= 5),
  ADD CONSTRAINT "buyer_profile_couleurs_sans_doublon"
    CHECK (text_array_sans_doublon("colors")),
  ADD CONSTRAINT "buyer_profile_poitrine_bornee"
    CHECK ("chest_cm" BETWEEN 40 AND 200),
  ADD CONSTRAINT "buyer_profile_taille_cm_bornee"
    CHECK ("waist_cm" BETWEEN 40 AND 200),
  ADD CONSTRAINT "buyer_profile_hanches_bornees"
    CHECK ("hip_cm" BETWEEN 40 AND 200);

COMMIT;
