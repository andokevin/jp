-- F0.3 — deux états de plus pour une demande de récupération (issue #521).
-- Spec : docs/specs/F0.3-recuperation.md §5.
--
-- Une migration À PART : PostgreSQL refuse qu'une valeur ajoutée à un
-- énuméré serve dans la transaction qui l'ajoute. Les contraintes qui s'en
-- servent sont dans la migration suivante.
--
--   confirmed — acceptée ET nouvelle adresse vérifiée par code (RR-7)
--   cancelled — annulée par une connexion de la propriétaire (RR-9)
--   expired   — acceptée mais jamais confirmée dans les 72 h (RR-10)
ALTER TYPE "request_state" ADD VALUE IF NOT EXISTS 'confirmed';
ALTER TYPE "request_state" ADD VALUE IF NOT EXISTS 'cancelled';
ALTER TYPE "request_state" ADD VALUE IF NOT EXISTS 'expired';
