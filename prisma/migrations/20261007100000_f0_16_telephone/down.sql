-- Inverse de 20261007100000_f0_16_telephone/migration.sql.
-- La normalisation des numéros lisibles n'est pas défaite (même numéro,
-- autre écriture) ; les numéros effacés sont restaurés depuis la sauvegarde.
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261007100000_f0_16_telephone';
BEGIN;
ALTER TABLE "app_user"
  DROP CONSTRAINT "app_user_telephone_format",
  DROP CONSTRAINT "app_user_telephone_verifie_a_un_numero";
UPDATE "app_user" u SET "phone" = s."phone", "phone_verified_at" = s."phone_verified_at"
  FROM "sauvegarde"."f0_16_telephones_effaces" s WHERE s."user_id" = u."id" AND u."phone" IS NULL;
DROP TABLE "sauvegarde"."f0_16_telephones_effaces";
COMMIT;
