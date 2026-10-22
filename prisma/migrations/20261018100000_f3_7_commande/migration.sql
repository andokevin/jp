-- F3.7 — création de commande (docs/specs/F3.7-commande.md, D2 à D4).

-- D2 — le numéro lisible (« #1042 ») vient d'une séquence dédiée, jamais
-- d'un comptage : deux commandes simultanées ne peuvent pas lire le même
-- maximum. Quatre chiffres dès la première : on le dit au téléphone.
CREATE SEQUENCE "sales_order_numero_seq" AS bigint START WITH 1001;
GRANT USAGE, SELECT ON SEQUENCE "sales_order_numero_seq" TO jp_app;

-- D3 — chaque ligne cite la réservation qu'elle paiera (F4.1 la consomme).
ALTER TABLE "order_line" ADD COLUMN "reservation_id" UUID;
ALTER TABLE "order_line" ADD CONSTRAINT "order_line_reservation_id_fkey"
  FOREIGN KEY ("reservation_id") REFERENCES "reservation"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "order_line_reservation_id_idx" ON "order_line"("reservation_id");

-- D4 — le total figé se réexplique : rien n'est ajouté ni retiré en douce.
ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_total_coherent"
  CHECK ("total" = "subtotal" + "shipping_fee" - "discount" - "shipping_discount" - "wallet_credit_used");
