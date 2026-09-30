-- Inverse de 20261012100000_f1_10_reservation/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261012100000_f1_10_reservation';
-- Échoue si des demandes en file (sans échéance) existent : les annuler d'abord.
BEGIN;
DROP INDEX "reservation_file_idx";
ALTER TABLE "reservation" DROP CONSTRAINT "reservation_rang_positif";
ALTER TABLE "reservation" DROP CONSTRAINT "reservation_suspension_active";
ALTER TABLE "reservation" DROP CONSTRAINT "reservation_active_datee";
ALTER TABLE "reservation" ALTER COLUMN "expires_at" SET NOT NULL;
COMMIT;
