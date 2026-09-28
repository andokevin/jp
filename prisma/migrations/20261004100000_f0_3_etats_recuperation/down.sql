-- Inverse de 20261004100000_f0_3_etats_recuperation/migration.sql.
-- PostgreSQL ne sait pas retirer une valeur d'un énuméré : à jouer à la main
-- après le down de 20261004100100, seulement si aucune ligne ne les porte.
--   ALTER TYPE "request_state" RENAME TO "request_state_ancien";
--   (valeurs retirées : confirmed, cancelled, expired)
--   CREATE TYPE "request_state" AS ENUM ('pending', 'in_progress', 'accepted', 'rejected');
--   ALTER TABLE ... ALTER COLUMN "state" TYPE "request_state" USING "state"::text::"request_state";
--   DROP TYPE "request_state_ancien";
--   DELETE FROM _prisma_migrations WHERE migration_name = '20261004100000_f0_3_etats_recuperation';
SELECT 1;
