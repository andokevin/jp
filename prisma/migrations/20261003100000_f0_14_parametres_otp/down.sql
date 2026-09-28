-- Inverse de 20261003100000_f0_14_parametres_otp/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261003100000_f0_14_parametres_otp';
BEGIN;
DROP INDEX "otp_code_dernier_actif_idx";
ALTER TABLE "setting" DROP CONSTRAINT "setting_otp_entier_positif";
DELETE FROM "setting" WHERE "key" IN (
  'otp_ttl_s', 'otp_max_par_minute', 'otp_max_par_heure',
  'otp_max_par_jour', 'otp_max_par_ip_10min', 'otp_max_tentatives'
);
COMMIT;
