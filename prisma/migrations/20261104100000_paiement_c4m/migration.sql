-- Lot P — C4M, second moyen d'encaissement à côté de Papi.
-- Une tentative C4M (MVola) n'a pas de page de paiement : la demande arrive
-- sur le téléphone du payeur. Elle a un identifiant chez C4M (« XP-… »), par
-- lequel la relecture et le webhook la retrouvent, et une échéance (15 min).
ALTER TABLE "payment" ADD COLUMN "provider_payment_id" TEXT;
CREATE UNIQUE INDEX "payment_provider_payment_id_key" ON "payment"("provider_payment_id");

-- La règle « un lien posé l'est entier » (F4.1, D2) reste celle de Papi. Une
-- tentative C4M a une échéance sans page ni jeton de notification (le
-- webhook est signé, pas jeté).
ALTER TABLE "payment" DROP CONSTRAINT "payment_lien_complet";
ALTER TABLE "payment" ADD CONSTRAINT "payment_lien_complet"
  CHECK ("provider" = 'c4m'
     OR (("link_url" IS NULL) = ("link_expires_at" IS NULL)
     AND ("link_url" IS NULL) = ("notification_token_hash" IS NULL)));

-- Une tentative C4M qui attend le payeur a son identifiant chez C4M.
ALTER TABLE "payment" ADD CONSTRAINT "payment_c4m_identifiee"
  CHECK ("provider" IS DISTINCT FROM 'c4m' OR "status" = 'initiated'
     OR "status" = 'failed' OR "provider_payment_id" IS NOT NULL);
