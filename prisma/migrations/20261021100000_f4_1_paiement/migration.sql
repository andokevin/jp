-- F4.1 — paiement par Papi, encaissement sur un compte unique (v1)
-- docs/specs/F4.1-paiement.md, D1 à D5.

-- D2 — le moyen de paiement n'est connu qu'une fois le payeur passé sur la
-- page de Papi (MVola, Orange Money, Airtel Money ou carte) : NULL avant.
ALTER TABLE "payment" ALTER COLUMN "method" DROP NOT NULL;

-- D2 — ce que le prestataire a remis à la création du lien.
ALTER TABLE "payment"
  ADD COLUMN "provider" TEXT,
  ADD COLUMN "merchant_reference" TEXT,
  ADD COLUMN "notification_token_hash" TEXT,
  ADD COLUMN "link_url" TEXT,
  ADD COLUMN "link_expires_at" TIMESTAMPTZ(6);

-- D2 — la référence envoyée à Papi (« JP-1042-1 ») désigne UNE tentative :
-- c'est par elle que la notification et la relecture retrouvent la ligne.
CREATE UNIQUE INDEX "payment_merchant_reference_key" ON "payment"("merchant_reference");

-- D2 — un lien posé l'est entier : l'adresse, son échéance et le jeton de
-- notification arrivent ensemble, ou aucun.
ALTER TABLE "payment" ADD CONSTRAINT "payment_lien_complet"
  CHECK (("link_url" IS NULL) = ("link_expires_at" IS NULL)
     AND ("link_url" IS NULL) = ("notification_token_hash" IS NULL));

-- D2 — confirmé ⇒ le moyen et la référence du prestataire sont connus.
ALTER TABLE "payment" ADD CONSTRAINT "payment_confirme_complet"
  CHECK ("status" <> 'confirmed' OR ("method" IS NOT NULL AND "external_reference" IS NOT NULL));

-- D4 — une réservation reste suspendue tant que le lien de paiement vit
-- (une heure chez Papi) : le plafond passe de 15 à 65 minutes. Seulement si
-- personne ne l'a réglé à la main entre-temps.
UPDATE "setting" SET "value" = '3900'
 WHERE "key" = 'duree_max_suspension_s' AND "value" = '900';
