-- F0.16 — le téléphone en contact de livraison (issue #565).
-- Spec : docs/specs/F0.16-telephone.md D1, D4, RT-5.
--
-- Aucune table nouvelle : le numéro et sa date de vérification existent
-- depuis F0.1, `shipment.verified_phone` depuis le schéma de livraison.

-- D1 — un seul format stocké, national. Toute écriture LISIBLE d'un mobile
-- malgache est ramenée, sur ses seuls chiffres : 034 12 345 67, 034-12-…,
-- +261…, 261…, 00261…, 341234567.
UPDATE "app_user" SET "phone" = CASE
    WHEN regexp_replace("phone", '\D', '', 'g') ~ '^03[2-9][0-9]{7}$'
      THEN regexp_replace("phone", '\D', '', 'g')
    WHEN regexp_replace("phone", '\D', '', 'g') ~ '^(00)?2613[2-9][0-9]{7}$'
      THEN '0' || right(regexp_replace("phone", '\D', '', 'g'), 9)
    WHEN regexp_replace("phone", '\D', '', 'g') ~ '^3[2-9][0-9]{7}$'
      THEN '0' || regexp_replace("phone", '\D', '', 'g')
    ELSE "phone" END
  WHERE "phone" IS NOT NULL;

-- Ce qui reste illisible (un fixe 020…, une faute) ne joint pas un mobile :
-- effacé, avec sa vérification — mais GARDÉ ici, que `down.sql` restaure
-- (revue : une migration qui perd en silence n'est pas réversible).
-- Dans un schéma à part : hors du modèle Prisma, qui ne la gère pas.
CREATE SCHEMA IF NOT EXISTS "sauvegarde";
REVOKE ALL ON SCHEMA "sauvegarde" FROM PUBLIC;
CREATE TABLE "sauvegarde"."f0_16_telephones_effaces" (
  "user_id" UUID PRIMARY KEY,
  "phone" TEXT NOT NULL,
  "phone_verified_at" TIMESTAMPTZ(6)
);
INSERT INTO "sauvegarde"."f0_16_telephones_effaces" ("user_id", "phone", "phone_verified_at")
  SELECT "id", "phone", "phone_verified_at" FROM "app_user"
  WHERE "phone" IS NOT NULL AND "phone" !~ '^03[2-9][0-9]{7}$';

UPDATE "app_user" SET "phone" = NULL, "phone_verified_at" = NULL
  WHERE "phone" IS NOT NULL AND "phone" !~ '^03[2-9][0-9]{7}$';
UPDATE "app_user" SET "phone_verified_at" = NULL WHERE "phone" IS NULL;

ALTER TABLE "app_user"
  ADD CONSTRAINT "app_user_telephone_format"
    CHECK ("phone" IS NULL OR "phone" ~ '^03[2-9][0-9]{7}$'),
  -- RT-5 — « vérifié » sans numéro n'a pas de sens. Effacer le numéro efface
  -- la vérification : l'anonymisation (F0.11) le fait dans le même UPDATE.
  ADD CONSTRAINT "app_user_telephone_verifie_a_un_numero"
    CHECK ("phone_verified_at" IS NULL OR "phone" IS NOT NULL);
