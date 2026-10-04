-- F0.10 — la session invitée, porteuse d'une réservation avant l'inscription
-- (issue #547). Spec : docs/specs/F0.10-invite.md §3, D1 et D2.
--
-- `reservation.guest_session_id` existait depuis F3 sans rien désigner :
-- n'importe quel UUID y passait. Cette table lui donne une cible, une durée de
-- vie et une trace du rattachement.

CREATE TABLE "guest_session" (
    "id" UUID NOT NULL,
    -- L'empreinte SHA-256 du jeton, jamais le jeton : une fuite de la base ne
    -- doit pas livrer les réservations invitées en cours (D1).
    "token_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    -- Le compte qui a repris la session, et quand. Posés ensemble, une fois :
    -- une session rattachée ne se rattache plus (RI-6).
    "attached_user_id" UUID,
    "attached_at" TIMESTAMPTZ(6),

    CONSTRAINT "guest_session_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "guest_session_token_hash_key" ON "guest_session"("token_hash");

-- La forme d'une empreinte : 64 caractères hexadécimaux minuscules. Un jeton
-- en clair écrit ici par erreur est refusé par la base, pas découvert à l'audit.
ALTER TABLE "guest_session" ADD CONSTRAINT "guest_session_empreinte"
  CHECK ("token_hash" ~ '^[0-9a-f]{64}$');

ALTER TABLE "guest_session" ADD CONSTRAINT "guest_session_duree_positive"
  CHECK ("expires_at" > "created_at");

-- « Rattachée » a une seule forme : les deux colonnes, ou aucune. Sans ce
-- CHECK, une session avec un compte mais sans date serait-elle rattachée ?
ALTER TABLE "guest_session" ADD CONSTRAINT "guest_session_rattachement_complet"
  CHECK (("attached_user_id" IS NULL) = ("attached_at" IS NULL));

-- RESTRICT comme `reservation.user_id` : un compte n'est jamais supprimé,
-- il est anonymisé (F0.11).
ALTER TABLE "guest_session" ADD CONSTRAINT "guest_session_attached_user_id_fkey"
  FOREIGN KEY ("attached_user_id") REFERENCES "app_user"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- La clé étrangère qui manquait (D2). RESTRICT et non CASCADE (l'historique
-- des réservations partirait avec la session) ni SET NULL (la réservation
-- n'aurait plus aucun porteur : `reservation_porteur_unique` refuserait).
-- Une valeur orpheline déjà en base fait échouer la migration — voulu : elle
-- désigne une réservation que personne ne peut payer ni libérer.
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_guest_session_id_fkey"
  FOREIGN KEY ("guest_session_id") REFERENCES "guest_session"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- Le rattachement cherche « les réservations de CETTE session invitée ».
-- Partiel : les réservations de compte, l'immense majorité, n'y entrent pas.
CREATE INDEX "reservation_guest_session_id_status_idx" ON "reservation"("guest_session_id", "status")
  WHERE "guest_session_id" IS NOT NULL;

-- Le rôle applicatif ne modifie QUE le rattachement. Sans ce REVOKE, un
-- défaut applicatif (ou une injection) pourrait repousser `expires_at` ou
-- réécrire `token_hash` — prolonger ou détourner une session invitée. Les
-- droits par défaut du socle accordent UPDATE sur toute table neuve : on le
-- retire, puis on le rend colonne par colonne.
REVOKE UPDATE ON "guest_session" FROM jp_app;
GRANT UPDATE ("attached_user_id", "attached_at") ON "guest_session" TO jp_app;
