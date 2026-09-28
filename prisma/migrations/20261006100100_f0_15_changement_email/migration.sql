-- F0.15 — la demande de changement d'adresse garde l'ancienne adresse, sa
-- bascule et sa contestation ; le numéro mobile money est gelé pendant la
-- fenêtre de contestation (issue #559). Spec : docs/specs/F0.15-changement-email.md.

-- D3 — la nouvelle adresse n'est connue qu'au troisième pas ; l'ancienne est
-- gardée pour pouvoir y revenir (RE-5). Les lignes déjà là (aucune en
-- production) reçoivent l'adresse actuelle du compte.
ALTER TABLE "email_change_request"
  ALTER COLUMN "new_email" DROP NOT NULL,
  ADD COLUMN "old_email" TEXT,
  ADD COLUMN "completed_at" TIMESTAMPTZ(6),
  ADD COLUMN "contest_token_hash" TEXT,
  ADD COLUMN "contest_expires_at" TIMESTAMPTZ(6),
  ADD COLUMN "contested_at" TIMESTAMPTZ(6);
UPDATE "email_change_request" d SET "old_email" = u."email"
  FROM "app_user" u WHERE u."id" = d."user_id";
-- Une ligne `completed` d'avant F0.15 n'a pas de lien de contestation : elle
-- ferait échouer le CHECK ci-dessous. Aucune en production ; par sûreté,
-- elle devient `abandoned` (revue).
UPDATE "email_change_request" SET "step" = 'abandoned' WHERE "step" = 'completed';
ALTER TABLE "email_change_request"
  ALTER COLUMN "old_email" SET NOT NULL,
  -- Une demande naît au premier pas (RE-1), plus au deuxième.
  ALTER COLUMN "step" SET DEFAULT 'requested';

ALTER TABLE "email_change_request"
  ADD CONSTRAINT "email_change_adresses_distinctes"
    CHECK ("new_email" IS NULL OR "new_email" <> "old_email"),
  -- « Basculée » a une seule forme : la nouvelle adresse, la date, et le
  -- lien de contestation (RE-5) — une bascule sans lien ne se conteste pas.
  ADD CONSTRAINT "email_change_bascule_complete"
    CHECK ("step" NOT IN ('completed', 'contested') OR (
      "new_email" IS NOT NULL AND "completed_at" IS NOT NULL
      AND "contest_token_hash" IS NOT NULL AND "contest_expires_at" IS NOT NULL)),
  ADD CONSTRAINT "email_change_contestation_datee"
    CHECK (("step" = 'contested') = ("contested_at" IS NOT NULL));

-- D4 — le lien se retrouve par son empreinte, et ne sert qu'à une demande.
CREATE UNIQUE INDEX "email_change_contest_token_key"
  ON "email_change_request" ("contest_token_hash");

-- Revue B2 — « cette adresse est-elle réservée par une contestation ? » :
-- lue à chaque création de compte et à chaque bascule.
CREATE INDEX "email_change_ancienne_reservee_idx"
  ON "email_change_request" ("old_email", "contest_expires_at")
  WHERE "step" = 'completed';

-- RE-4 — UNE demande ouverte par compte, tenue par la base : deux « Changer
-- mon email » simultanés ne passent pas tous deux.
CREATE UNIQUE INDEX "email_change_une_ouverte_par_compte"
  ON "email_change_request" ("user_id")
  WHERE "step" IN ('requested', 'old_verified');

-- RE-6 — le gel du numéro mobile money s'étend : une récupération ouverte
-- (F0.3), OU une bascule d'adresse de moins de sept jours, non contestée.
-- Même déclencheur, même message d'origine, une condition de plus.
CREATE OR REPLACE FUNCTION "shop_msisdn_gele_pendant_recuperation"() RETURNS trigger AS $$
BEGIN
  IF NEW."mobile_money_msisdn" IS NOT NULL
     AND (NEW."mobile_money_msisdn" IS DISTINCT FROM OLD."mobile_money_msisdn"
          OR NEW."user_id" IS DISTINCT FROM OLD."user_id") THEN
    IF EXISTS (
       SELECT 1 FROM "password_recovery_request"
       WHERE "target_user_id" IN (OLD."user_id", NEW."user_id")
         AND ("state" = 'pending'
              OR ("state" = 'accepted' AND "answer_at" > now() - interval '72 hours'))
     ) THEN
      RAISE EXCEPTION 'Récupération de compte en cours (F0.3) : le numéro mobile money est gelé.'
        USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (
       SELECT 1 FROM "email_change_request"
       WHERE "user_id" IN (OLD."user_id", NEW."user_id")
         AND "step" = 'completed'
         AND "contest_expires_at" > now()
     ) THEN
      RAISE EXCEPTION 'Adresse email changée récemment (F0.15) : le numéro mobile money est gelé.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
