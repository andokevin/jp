-- F3.8 — annulation d'une commande (docs/specs/F3.8-annulation-acheteuse.md, D1).
-- Les colonnes servent aussi à F3.9 (annulation par la boutique).

ALTER TABLE "sales_order"
  ADD COLUMN "cancelled_at" TIMESTAMPTZ(6),
  ADD COLUMN "cancelled_by" TEXT,
  ADD COLUMN "cancel_reason" TEXT,
  ADD COLUMN "cancel_note" TEXT;

-- Qui a annulé : l'acheteuse ou la boutique, rien d'autre.
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_annule_par"
  CHECK ("cancelled_by" IS NULL OR "cancelled_by" IN ('buyer', 'shop'));

-- Annulée ⇒ datée et attribuée ; jamais l'un sans l'autre.
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_annulation_complete"
  CHECK (("cancelled_at" IS NULL) = ("cancelled_by" IS NULL)
     AND ("cancel_reason" IS NULL OR "cancelled_by" IS NOT NULL)
     AND ("cancel_note" IS NULL OR char_length("cancel_note") BETWEEN 1 AND 200));

-- F3.9 lira le taux d'annulation d'une boutique : les annulations datées.
CREATE INDEX "sales_order_cancelled_by_idx" ON "sales_order"("cancelled_by", "cancelled_at")
  WHERE "cancelled_by" IS NOT NULL;
