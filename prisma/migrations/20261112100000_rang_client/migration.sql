-- V2-11 — le rang client (F7.18), les paliers (F7.6), « Mes clientes » (F7.5)
--
-- Les tables existent depuis la conception (R-R11) ; on les complète.

-- R-R4 — la fidélisation est DÉSACTIVABLE : active par défaut. La colonne
-- existait (défaut `false`) sans qu'aucun code ne la lise : aucune boutique
-- ne l'a donc choisie, on peut l'allumer pour toutes.
ALTER TABLE "shop" ALTER COLUMN "loyalty_enabled" SET DEFAULT true;
UPDATE "shop" SET "loyalty_enabled" = true;

-- R-R10 — jusqu'à quand le palier tient sans nouvelle commande, et la date
-- de l'avertissement envoyé (une fois par échéance).
ALTER TABLE "customer_rank" ADD COLUMN "tier_kept_until" TIMESTAMPTZ(6);
ALTER TABLE "customer_rank" ADD COLUMN "tier_warned_at" TIMESTAMPTZ(6);
CREATE INDEX "customer_rank_echeance" ON "customer_rank" ("tier_kept_until")
  WHERE "tier_kept_until" IS NOT NULL;

-- Un palier a au moins un seuil ; aucun n'est négatif.
ALTER TABLE "loyalty_tier" ADD CONSTRAINT "loyalty_tier_seuils"
  CHECK ("amount_threshold" >= 0 AND "orders_threshold" >= 0
         AND ("amount_threshold" > 0 OR "orders_threshold" > 0));

-- La fenêtre de 12 mois se lit par couple et par date.
CREATE INDEX "confirmed_sale_log_fenetre" ON "confirmed_sale_log" ("shop_id", "user_id", "confirmed_at");

-- Une trace d'achat ne s'efface pas : le rattrapage (R-R11) en dépend.
REVOKE DELETE ON "confirmed_sale_log" FROM jp_app;

ALTER TABLE "customer_note" ADD CONSTRAINT "customer_note_longueur" CHECK (char_length("text") <= 1000);
