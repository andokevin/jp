-- F0.14 — les plafonds OTP deviennent des paramètres (issue #31).
-- Spec : docs/specs/F0.14-debit-otp.md RD-1, D4 ; mini-plan §3 ; R-O1.
--
-- « Aucune table nouvelle » (mini-plan) : les compteurs de débit vivent dans
-- Redis, expirés par TTL ; le compteur de tentatives reste `otp_code.attempts`.
-- Ce qui entre en base, ce sont les SEUILS — pour qu'un incident (une vague
-- de demandes, un prestataire de courriel qui rationne) se règle sans
-- redéploiement.

-- Les valeurs sont celles du contrat (`auth.OTP_RATE_LIMITS`) : le serveur
-- retombe sur elles si une ligne manque. `ON CONFLICT DO NOTHING` : une base
-- où quelqu'un les a déjà posées garde ses valeurs.
INSERT INTO "setting" ("key", "value", "type", "description") VALUES
  ('otp_ttl_s',            '600', 'duration_s', 'Validité d’un code de connexion, en secondes (F0.14, R-C7).'),
  ('otp_max_par_minute',   '1',   'integer',    'Codes envoyés à une même adresse par minute (F0.14, R-C7).'),
  ('otp_max_par_heure',    '5',   'integer',    'Codes envoyés à une même adresse par heure (F0.14, R-C7).'),
  ('otp_max_par_jour',     '10',  'integer',    'Codes envoyés à une même adresse par jour (F0.14, R-C7).'),
  ('otp_max_par_ip_10min', '50',  'integer',    'Demandes de code depuis une même adresse IP en 10 minutes (F0.14, R-C7).'),
  ('otp_max_tentatives',   '5',   'integer',    'Saisies permises pour un même code (F0.14, R-C7).')
ON CONFLICT ("key") DO NOTHING;

-- Un seuil OTP est un entier strictement positif, de six chiffres au plus.
-- « 0 » fermerait la connexion à tout le monde ; « abc » ferait retomber le
-- serveur sur le défaut sans que personne le voie. La base refuse les deux.
ALTER TABLE "setting" ADD CONSTRAINT "setting_otp_entier_positif"
  CHECK ("key" NOT LIKE 'otp\_%' OR "value" ~ '^[1-9][0-9]{0,5}$');

-- La recherche de `verifierCode` : « le dernier code NON CONSOMMÉ de cette
-- adresse ». Partiel : RD-4 écrit désormais une ligne née consommée pour
-- chaque demande sans objet ; elles n'ont rien à faire dans cet index.
CREATE INDEX "otp_code_dernier_actif_idx" ON "otp_code" ("email", "created_at" DESC)
  WHERE "consumed_at" IS NULL;
