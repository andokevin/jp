-- F0.11 — désactivation et suppression de compte, étape base de données.
-- Spécification : docs/specs/F0.11-suppression-compte.md §2 et §4.
-- Inverse exact dans `down.sql` (sauf la valeur d'énumération, voir la
-- migration précédente).
BEGIN;

-- 1. Les trois dates du cycle de vie.
ALTER TABLE "app_user"
  ADD COLUMN "deactivated_at"        TIMESTAMPTZ(6),
  ADD COLUMN "deletion_requested_at" TIMESTAMPTZ(6),
  ADD COLUMN "deleted_at"            TIMESTAMPTZ(6);

-- 2. Une suppression programmée n'existe que sur un compte inactif. Sans
--    cette contrainte, un compte « actif » avec une date de suppression
--    serait anonymisé par le balayage alors qu'il vend encore.
--    `suspended` est admis : une sanction pendant le délai ne doit pas effacer
--    la demande de la personne.
ALTER TABLE "app_user"
  ADD CONSTRAINT "app_user_suppression_sur_compte_inactif"
  CHECK ("deletion_requested_at" IS NULL OR "status" IN ('deactivated', 'suspended'));

-- 3. Désactivé ⇔ daté : l'écran dit « depuis le … », la date doit exister.
ALTER TABLE "app_user"
  ADD CONSTRAINT "app_user_desactive_date"
  CHECK (("status" = 'deactivated') = ("deactivated_at" IS NOT NULL));

-- 4. Supprimé ⇒ anonyme. C'est la promesse faite à la personne, tenue par la
--    base : aucun code, présent ou futur, ne peut marquer un compte supprimé
--    en y laissant son nom.
ALTER TABLE "app_user"
  ADD CONSTRAINT "app_user_supprime_anonyme"
  CHECK (
    "status" <> 'deleted' OR (
      "email" LIKE 'supprime+%@jp.invalid'
      AND "first_name" IS NULL AND "last_name" IS NULL
      AND "phone" IS NULL AND "photo_url" IS NULL
      AND "birth_date" IS NULL AND "gender" IS NULL
      AND "password_fingerprint" IS NULL
      AND "deleted_at" IS NOT NULL
      AND "deletion_requested_at" IS NULL
    )
  );

-- 5. Supprimé est définitif — tous rôles, propriétaire compris.
CREATE OR REPLACE FUNCTION "app_user_suppression_definitive"() RETURNS trigger AS $$
BEGIN
  IF OLD."status" = 'deleted' THEN
    RAISE EXCEPTION 'Compte supprimé (F0.11) : il ne se modifie plus.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "app_user_supprime_fige"
  BEFORE UPDATE ON "app_user"
  FOR EACH ROW EXECUTE FUNCTION "app_user_suppression_definitive"();

-- 6. Le balayage quotidien ne lit que les comptes en attente : index partiel.
CREATE INDEX "app_user_deletion_requested_at_idx"
  ON "app_user"("deletion_requested_at")
  WHERE "deletion_requested_at" IS NOT NULL;

-- 7. Le déclencheur F0.6 figeait TOUT dossier fermé pour minorité — y compris
--    l'effacement des valeurs déclarées qu'exige l'anonymisation (spec F0.11
--    §4). On l'assouplit de ce seul geste : passer le numéro et le nom
--    déclarés à NULL, rien d'autre. Le verdict, le motif et le refus
--    définitif restent intouchables.
--    ⚠️ Cette migration DOIT rester datée après
--    20261003080000_f0_6_verification_garanties, qui crée ce déclencheur :
--    plus tôt, celle-ci le remplacerait à nouveau et l'assouplissement serait
--    perdu sans un bruit.
CREATE OR REPLACE FUNCTION "verification_request_refus_definitif_fige"() RETURNS trigger AS $$
BEGIN
  IF OLD."final_refusal" THEN
    IF NEW."declared_msisdn" IS NULL
       AND NEW."declared_holder_name" IS NULL
       AND NEW."state" = OLD."state"
       AND NEW."final_refusal" = OLD."final_refusal"
       AND NEW."decision_reason" IS NOT DISTINCT FROM OLD."decision_reason"
       AND NEW."requester_id" = OLD."requester_id"
       AND NEW."created_at" = OLD."created_at" THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION
      'Dossier de verification ferme definitivement (R-V6), il ne se modifie plus.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMIT;
