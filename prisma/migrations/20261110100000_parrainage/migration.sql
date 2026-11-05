-- V2-9 (F7.12) — le parrainage : acheteuse (réduction puis bon) et boutique
-- (commission réduite). Tout est payé par JP : la boutique touche son dû.

CREATE TYPE "referral_type" AS ENUM ('acheteuse', 'boutique');
CREATE TYPE "referral_status" AS ENUM ('pending', 'validated');

-- Un code par personne et par type, stable : il circule sur WhatsApp.
CREATE TABLE "referral_code" (
  "user_id" UUID NOT NULL REFERENCES "app_user"("id") ON DELETE RESTRICT,
  "type" "referral_type" NOT NULL,
  "code" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  PRIMARY KEY ("user_id", "type"),
  CONSTRAINT "referral_code_code_key" UNIQUE ("code"),
  CONSTRAINT "referral_code_forme" CHECK ("code" ~ '^JP[A-HJKMNP-Z2-9]{6}$')
);

-- Un parrainage par invitée et par type ; jamais soi-même ; daté une fois validé.
CREATE TABLE "referral" (
  "id" UUID NOT NULL PRIMARY KEY,
  "type" "referral_type" NOT NULL,
  "sponsor_id" UUID NOT NULL REFERENCES "app_user"("id") ON DELETE RESTRICT,
  "referee_id" UUID NOT NULL REFERENCES "app_user"("id") ON DELETE RESTRICT,
  "code" TEXT NOT NULL,
  "status" "referral_status" NOT NULL DEFAULT 'pending',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "validated_at" TIMESTAMPTZ(6),
  CONSTRAINT "referral_un_par_type" UNIQUE ("referee_id", "type"),
  CONSTRAINT "referral_pas_soi" CHECK ("sponsor_id" <> "referee_id"),
  CONSTRAINT "referral_valide_date" CHECK (("status" = 'validated') = ("validated_at" IS NOT NULL))
);
CREATE INDEX "referral_marraine" ON "referral" ("sponsor_id", "type", "status", "validated_at");

-- Le bon de la marraine : un par parrainage validé ; posé sur une commande
-- (`used_order_id`), il revient si elle est annulée (lu par le statut).
CREATE TABLE "voucher" (
  "id" UUID NOT NULL PRIMARY KEY,
  "user_id" UUID NOT NULL REFERENCES "app_user"("id") ON DELETE RESTRICT,
  "amount" INTEGER NOT NULL CHECK ("amount" > 0),
  "reason" TEXT NOT NULL,
  "referral_id" UUID REFERENCES "referral"("id") ON DELETE RESTRICT,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "used_order_id" UUID REFERENCES "sales_order"("id") ON DELETE RESTRICT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "voucher_un_par_parrainage" UNIQUE ("referral_id")
);
CREATE INDEX "voucher_porteuse" ON "voucher" ("user_id", "expires_at");

-- La commande portait déjà de quoi le dire : `discount` (somme des remises
-- de ligne, R-U7) et `wallet_credit_used` (le bon), sous le CHECK
-- `total = subtotal + shipping_fee - discount - shipping_discount - wallet_credit_used`.

-- Une trace d'argent ne s'efface pas : le rôle applicatif ne supprime ni un
-- parrainage ni un bon (les privilèges par défaut accordent le reste).
REVOKE DELETE ON "referral", "voucher" FROM jp_app;
