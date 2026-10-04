-- Inverse de 20261004090000_f0_5_profil_acheteur/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261004090000_f0_5_profil_acheteur';
-- Les préférences saisies depuis F0.5 sont perdues ; `clothing_preferences`
-- (F0.1) reste intacte.
BEGIN;

ALTER TABLE "buyer_profile"
  DROP CONSTRAINT "buyer_profile_taille_haut_connue",
  DROP CONSTRAINT "buyer_profile_taille_bas_connue",
  DROP CONSTRAINT "buyer_profile_pointure_bornee",
  DROP CONSTRAINT "buyer_profile_budget_complet",
  DROP CONSTRAINT "buyer_profile_budget_borne",
  DROP CONSTRAINT "buyer_profile_styles_connus",
  DROP CONSTRAINT "buyer_profile_styles_max_6",
  DROP CONSTRAINT "buyer_profile_styles_sans_doublon",
  DROP CONSTRAINT "buyer_profile_couleurs_connues",
  DROP CONSTRAINT "buyer_profile_couleurs_max_5",
  DROP CONSTRAINT "buyer_profile_couleurs_sans_doublon",
  DROP CONSTRAINT "buyer_profile_poitrine_bornee",
  DROP CONSTRAINT "buyer_profile_taille_cm_bornee",
  DROP CONSTRAINT "buyer_profile_hanches_bornees";

ALTER TABLE "buyer_profile"
  DROP COLUMN "top_size",
  DROP COLUMN "bottom_size",
  DROP COLUMN "shoe_size",
  DROP COLUMN "morphology",
  DROP COLUMN "budget_min",
  DROP COLUMN "budget_max",
  DROP COLUMN "styles",
  DROP COLUMN "colors",
  DROP COLUMN "chest_cm",
  DROP COLUMN "waist_cm",
  DROP COLUMN "hip_cm";

DROP FUNCTION "text_array_sans_doublon"(text[]);
DROP TYPE "morphology";

COMMIT;
