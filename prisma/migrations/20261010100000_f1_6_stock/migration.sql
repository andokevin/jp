-- F1.6 — gestion de stock, alerte de seuil (issue #48).
-- Spec : docs/specs/F1.6-stock.md (RS-6, RS-7, D3, D4).

-- D3 — la marque du franchissement : posée avec la notification, levée quand
-- le disponible repasse au-dessus du seuil. Une alerte par franchissement.
ALTER TABLE "variant" ADD COLUMN "low_stock_alerted_at" TIMESTAMPTZ(6);

-- RS-6 — le seuil d'alerte, de 0 à 9 999 (THRESHOLD_MAX du contrat).
ALTER TABLE "variant"
  ADD CONSTRAINT "variant_seuil_borne"
  CHECK ("alert_threshold" BETWEEN 0 AND 9999);

-- D4 — le balayage cherche les variantes actives, non marquées, au seuil ou
-- dessous : `disponible − seuil <= 0`. Un index d'expression partiel lui évite
-- de lire la table ; il ne contient que les variantes qui peuvent alerter.
CREATE INDEX "variant_a_alerter_idx"
  ON "variant" (("stock_quantity" - "reserved_quantity" - "alert_threshold"))
  WHERE "archived_at" IS NULL AND "low_stock_alerted_at" IS NULL;

-- D3 — le réarmement ne lit que les variantes marquées : peu nombreuses.
CREATE INDEX "variant_alerte_posee_idx"
  ON "variant" ("id")
  WHERE "low_stock_alerted_at" IS NOT NULL;
