-- F0.3 — la demande de récupération garde ses déclarations, sa décision et
-- son échéance ; le numéro mobile money est gelé pendant l'instruction
-- (issue #521). Spec : docs/specs/F0.3-recuperation.md §3, §4 (D1).

-- RR-2 — une demande sur une adresse INCONNUE s'enregistre comme les autres :
-- le compte visé devient facultatif.
ALTER TABLE "password_recovery_request" ALTER COLUMN "target_user_id" DROP NOT NULL;

-- RR-1 — les déclarations, telles que saisies. RR-3 — le score et les points
-- comparés : concorde ou non, JAMAIS les valeurs réelles du compte.
-- RR-4 — l'échéance de lecture. RR-7 — la confirmation.
ALTER TABLE "password_recovery_request"
  ADD COLUMN "declared_first_name" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "declared_last_order" TEXT,
  ADD COLUMN "declared_amount" INTEGER,
  ADD COLUMN "declared_phone" TEXT,
  ADD COLUMN "score" SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN "points" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "answer_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  ADD COLUMN "confirmed_at" TIMESTAMPTZ(6),
  ADD COLUMN "ip_address" INET;
-- Les défauts ne servaient qu'aux lignes déjà là : une demande neuve DOIT
-- dire le prénom déclaré, et son échéance — un `answer_at` par défaut à
-- `now()` rendrait la décision lisible tout de suite (RR-4 contourné).
ALTER TABLE "password_recovery_request"
  ALTER COLUMN "declared_first_name" DROP DEFAULT,
  ALTER COLUMN "answer_at" DROP DEFAULT;

ALTER TABLE "password_recovery_request"
  ADD CONSTRAINT "recovery_numero_format" CHECK ("number" ~ '^REC-[A-Z2-7]{8}$'),
  ADD CONSTRAINT "recovery_adresses_distinctes" CHECK ("old_email" <> "new_email"),
  ADD CONSTRAINT "recovery_montant_positif" CHECK ("declared_amount" IS NULL OR "declared_amount" > 0),
  ADD CONSTRAINT "recovery_score_borne" CHECK ("score" BETWEEN 0 AND 6),
  -- « Confirmée » a une seule forme : l'état ET la date.
  ADD CONSTRAINT "recovery_confirmation_complete"
    CHECK (("state" = 'confirmed') = ("confirmed_at" IS NOT NULL)),
  -- RR-6 — un refus a toujours son motif écrit.
  ADD CONSTRAINT "recovery_refus_motive"
    CHECK ("state" <> 'rejected' OR "decision_reason" IS NOT NULL);

-- RR-5 — UNE demande ouverte par compte visé, tenu par la base : deux
-- demandes simultanées ne passent pas toutes deux. Une acceptation échue
-- passe à `expired` (RR-10) avant toute nouvelle demande, ce qui la sort de
-- cet index.
CREATE UNIQUE INDEX "recovery_une_ouverte_par_compte"
  ON "password_recovery_request" ("target_user_id")
  WHERE "state" IN ('pending', 'accepted');

-- RR-5 — « combien de refus (et d'annulations) sur ce compte depuis 30 jours ».
CREATE INDEX "recovery_refus_par_compte"
  ON "password_recovery_request" ("target_user_id", "created_at")
  WHERE "state" IN ('rejected', 'cancelled');

-- RR-8 — le gel du numéro mobile money (R-C14, DP-07), tenu par la base :
-- un état lisible, pas une règle éparpillée dans le code.
--
-- « Ouverte » = en attente, ou acceptée depuis moins de 72 h (RR-10) : une
-- acceptation jamais confirmée ne gèle pas le numéro pour toujours.
-- Vérifié sur l'ANCIEN et le NOUVEAU propriétaire, et déclenché aussi sur
-- `user_id` : sinon changer de propriétaire, puis de numéro, puis revenir,
-- passait à travers (défaut trouvé en revue). Mettre le numéro à NULL reste
-- permis : c'est ce que fait l'anonymisation d'un compte (F0.11).
CREATE OR REPLACE FUNCTION "shop_msisdn_gele_pendant_recuperation"() RETURNS trigger AS $$
BEGIN
  IF NEW."mobile_money_msisdn" IS NOT NULL
     AND (NEW."mobile_money_msisdn" IS DISTINCT FROM OLD."mobile_money_msisdn"
          OR NEW."user_id" IS DISTINCT FROM OLD."user_id")
     AND EXISTS (
       SELECT 1 FROM "password_recovery_request"
       WHERE "target_user_id" IN (OLD."user_id", NEW."user_id")
         AND ("state" = 'pending'
              OR ("state" = 'accepted' AND "answer_at" > now() - interval '72 hours'))
     ) THEN
    RAISE EXCEPTION 'Récupération de compte en cours (F0.3) : le numéro mobile money est gelé.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "shop_msisdn_gele"
  BEFORE UPDATE OF "mobile_money_msisdn", "user_id" ON "shop"
  FOR EACH ROW EXECUTE FUNCTION "shop_msisdn_gele_pendant_recuperation"();
