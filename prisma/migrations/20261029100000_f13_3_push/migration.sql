-- F13.3 (lot MVP 3) — les notifications poussées sur le téléphone
-- (docs/specs/F13.3-push.md, D2). Un jeton Expo par appareil.
CREATE TABLE "push_token" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_token_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "push_token_token_key" ON "push_token"("token");
CREATE INDEX "push_token_user_id_idx" ON "push_token"("user_id");

-- La suppression d'un compte emporte ses appareils : un jeton orphelin
-- recevrait les notifications de personne.
ALTER TABLE "push_token" ADD CONSTRAINT "push_token_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- D4 — une session coupée ou expirée ne reçoit plus rien ; supprimée,
-- elle emporte ses jetons.
ALTER TABLE "push_token" ADD CONSTRAINT "push_token_session_id_fkey"
  FOREIGN KEY ("session_id") REFERENCES "session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "push_token" ADD CONSTRAINT "push_token_forme"
  CHECK ("token" ~ '^Expo(nent)?PushToken\[[^]]+\]$' AND char_length("token") <= 200);
ALTER TABLE "push_token" ADD CONSTRAINT "push_token_plateforme"
  CHECK ("platform" IN ('android', 'ios'));

-- D3 — ce que le travail d'envoi relit : les notifications in-app pas encore
-- poussées (`sent_at` nul), les plus récentes.
CREATE INDEX "notification_a_pousser" ON "notification"("created_at")
  WHERE "channel" = 'in_app' AND "sent_at" IS NULL;
