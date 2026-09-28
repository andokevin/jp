-- F0.15 — trois étapes de plus pour une demande de changement d'adresse
-- (issue #559). Spec : docs/specs/F0.15-changement-email.md D2.
--
-- Une migration À PART : PostgreSQL refuse qu'une valeur ajoutée à un
-- énuméré serve dans la transaction qui l'ajoute. Les contraintes qui s'en
-- servent sont dans la migration suivante.
--
--   requested — créée, code envoyé à l'ANCIENNE adresse (RE-1)
--   contested — l'ancienne adresse a contesté la bascule (RE-5)
--   abandoned — remplacée par une demande plus récente (RE-4)
ALTER TYPE "email_change_step" ADD VALUE IF NOT EXISTS 'requested' BEFORE 'old_verified';
ALTER TYPE "email_change_step" ADD VALUE IF NOT EXISTS 'contested';
ALTER TYPE "email_change_step" ADD VALUE IF NOT EXISTS 'abandoned';
