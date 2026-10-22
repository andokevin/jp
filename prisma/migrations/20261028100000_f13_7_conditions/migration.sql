-- F13.7 — l'acceptation des conditions (docs/specs/F13.7-conditions.md, D2).
-- La version acceptée et sa date, posées ensemble ou pas du tout.
ALTER TABLE "app_user" ADD COLUMN "terms_version" TEXT;
ALTER TABLE "app_user" ADD COLUMN "terms_accepted_at" TIMESTAMPTZ(6);
ALTER TABLE "app_user" ADD CONSTRAINT "app_user_conditions_completes"
  CHECK (("terms_version" IS NULL) = ("terms_accepted_at" IS NULL));

-- RC-4 — `usage_event` est en ajout seul pour l'application (REVOKE de la
-- migration f10) : elle ne peut ni corriger ni effacer un événement. La purge
-- à 90 jours passe par cette fonction, qui tourne avec les droits de son
-- propriétaire et n'efface JAMAIS un événement de moins de 90 jours, quelle
-- que soit la limite demandée.
CREATE FUNCTION purger_usage_event(limite TIMESTAMPTZ) RETURNS INTEGER
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n INTEGER;
BEGIN
  DELETE FROM usage_event
   WHERE occurred_at < LEAST(limite, now() - interval '90 days');
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION purger_usage_event(TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION purger_usage_event(TIMESTAMPTZ) TO jp_app;
