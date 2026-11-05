-- V2-4a — le direct sans la vidéo (F2.1, F2.3, F2.4, F2.10).

-- F2.3 — un seul direct vivant (en cours ou en pause) par boutique : deux
-- démarrages simultanés, la base en refuse un.
CREATE UNIQUE INDEX "live_stream_un_vivant_par_boutique" ON "live_stream" ("shop_id")
  WHERE "status" IN ('ongoing', 'paused');

-- Un direct qui a démarré est daté ; un direct terminé a une fin.
ALTER TABLE "live_stream" ADD CONSTRAINT "live_stream_demarre_date"
  CHECK ("status" NOT IN ('ongoing', 'paused') OR "started_at" IS NOT NULL);
ALTER TABLE "live_stream" ADD CONSTRAINT "live_stream_fini_date"
  CHECK ("status" <> 'ended' OR "ended_at" IS NOT NULL);

ALTER TABLE "live_stream" ADD CONSTRAINT "live_stream_titre_court"
  CHECK (char_length("title") BETWEEN 1 AND 80);
ALTER TABLE "live_stream_message" ADD CONSTRAINT "live_stream_message_court"
  CHECK (char_length("text") BETWEEN 1 AND 200);

-- F2.10 — le chat se relit « après le dernier vu » : identifiants UUID v7,
-- croissants dans le temps.
CREATE INDEX "live_stream_message_suite" ON "live_stream_message" ("live_stream_id", "id");
