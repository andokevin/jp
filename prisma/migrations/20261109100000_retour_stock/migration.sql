-- V2-7 (F7.4) — « Prévenez-moi quand ça revient ».
--
-- Le balayage lit les demandes EN ATTENTE d'une variante, de la plus
-- ancienne à la plus récente : l'ordre d'arrivée est la règle.
CREATE INDEX "stock_alert_en_attente" ON "stock_alert" ("variant_id", "created_at")
  WHERE "notified_at" IS NULL;
