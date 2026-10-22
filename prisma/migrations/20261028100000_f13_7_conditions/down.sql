DROP FUNCTION purger_usage_event(TIMESTAMPTZ);
ALTER TABLE "app_user" DROP CONSTRAINT "app_user_conditions_completes";
ALTER TABLE "app_user" DROP COLUMN "terms_accepted_at";
ALTER TABLE "app_user" DROP COLUMN "terms_version";
