-- Inverse de 20261024100000_f5_11_fil_remise/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261024100000_f5_11_fil_remise';
BEGIN;
DROP TABLE "handover_message";
ALTER TABLE "handover_thread" DROP CONSTRAINT "handover_accord_sur_proposition";
ALTER TABLE "handover_thread" DROP CONSTRAINT "handover_proposition_complete";
ALTER TABLE "handover_thread" DROP CONSTRAINT "handover_lieu_longueur";
ALTER TABLE "handover_thread" DROP CONSTRAINT "handover_participants_deux";
ALTER TABLE "handover_thread" DROP CONSTRAINT "handover_thread_proposed_by_fkey";
ALTER TABLE "handover_thread" DROP COLUMN "proposed_at", DROP COLUMN "proposed_by";
COMMIT;
