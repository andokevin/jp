-- Inverse de 20261001100000_f0_10_session_invitee/migration.sql.
-- À jouer à la main (psql, propriétaire), puis :
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261001100000_f0_10_session_invitee';
BEGIN;
DROP INDEX "reservation_guest_session_id_status_idx";
ALTER TABLE "reservation" DROP CONSTRAINT "reservation_guest_session_id_fkey";
DROP TABLE "guest_session";
COMMIT;
