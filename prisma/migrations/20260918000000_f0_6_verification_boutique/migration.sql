-- F0.6 — aligner le schéma sur DP-05 (aucun décideur humain) et D1 (flux hébergé).

-- 1. app_user : `password_hash` est un doublon mort de `password_fingerprint`.
--    Créée par erreur le 01/09 (f0_1_auth_email_otp) alors que
--    `mot_de_passe_empreinte` existait déjà. Jamais lue, jamais écrite,
--    NULL sur les 4 comptes existants.
ALTER TABLE "app_user" DROP COLUMN "password_hash";

-- 2. verification_request : DP-05 a supprimé le back-office humain.
--    Le DROP COLUMN emporte au passage la FK
--    `demande_verification_decide_par_id_fkey` — Postgres supprime toute
--    contrainte qui dépend de la colonne.
ALTER TABLE "verification_request" DROP COLUMN "decided_by_id";
ALTER TABLE "verification_request" DROP COLUMN "decided_at";

-- 3. identity_document : le parcours hébergé ne dépose aucune pièce chez JP (D1).
--    Le DROP TABLE emporte l'unique (user_id, type) et la FK vers app_user.
--    Vérifié : 0 ligne, aucune FK entrante, aucune vue, aucune fonction PL/pgSQL.
DROP TABLE "identity_document";

-- Le type ne peut partir qu'APRÈS la table qui l'utilise. Il n'était référencé
-- que par `identity_document.type`.
DROP TYPE "identity_document_type";
