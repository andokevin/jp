-- F5.11 — fil de remise (docs/specs/F5.11-fil-remise.md, D2, D3).

-- La proposition en cours : qui l'a faite, et quand. Le lieu et le moment
-- vivent dans `agreed_location` / `agreed_time` ; `agreed_at` dit si elle est convenue.
ALTER TABLE "handover_thread"
  ADD COLUMN "proposed_by" UUID,
  ADD COLUMN "proposed_at" TIMESTAMPTZ(6);

ALTER TABLE "handover_thread" ADD CONSTRAINT "handover_thread_proposed_by_fkey"
  FOREIGN KEY ("proposed_by") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- RF-1 — deux participants, ni plus ni moins (le donateur d'un cadeau n'y est jamais).
ALTER TABLE "handover_thread" ADD CONSTRAINT "handover_participants_deux"
  CHECK (jsonb_typeof("participants") = 'array' AND jsonb_array_length("participants") = 2);

-- RF-3 — un lieu écrit à la main, ni vide ni roman.
ALTER TABLE "handover_thread" ADD CONSTRAINT "handover_lieu_longueur"
  CHECK ("agreed_location" IS NULL OR char_length("agreed_location") BETWEEN 2 AND 200);

-- D3 — une proposition est complète ou absente…
ALTER TABLE "handover_thread" ADD CONSTRAINT "handover_proposition_complete"
  CHECK (("proposed_by" IS NULL) = ("agreed_location" IS NULL)
     AND ("proposed_by" IS NULL) = ("agreed_time" IS NULL)
     AND ("proposed_by" IS NULL) = ("proposed_at" IS NULL));

-- … et un accord porte toujours sur une proposition.
ALTER TABLE "handover_thread" ADD CONSTRAINT "handover_accord_sur_proposition"
  CHECK ("agreed_at" IS NULL OR "proposed_by" IS NOT NULL);

-- RF-5 — les messages du fil.
CREATE TABLE "handover_message" (
    "id" UUID NOT NULL,
    "thread_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "handover_message_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "handover_message_texte" CHECK (char_length("text") BETWEEN 1 AND 500)
);

CREATE INDEX "handover_message_thread_id_created_at_idx"
  ON "handover_message"("thread_id", "created_at");

ALTER TABLE "handover_message" ADD CONSTRAINT "handover_message_thread_id_fkey"
  FOREIGN KEY ("thread_id") REFERENCES "handover_thread"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "handover_message" ADD CONSTRAINT "handover_message_author_id_fkey"
  FOREIGN KEY ("author_id") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- La trace qu'on fournit quand le recours est externe (DP-07) : ajout seul.
-- ALTER DEFAULT PRIVILEGES (socle) vient d'accorder UPDATE et DELETE : on les retire.
REVOKE UPDATE, DELETE ON "handover_message" FROM jp_app;
