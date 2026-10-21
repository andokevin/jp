-- F6.3 / F6.4 — signalement d'un problème sur une commande
-- (docs/specs/F6.3-signalement.md, D1 à D3).

-- D1 — la boutique visée, figée à l'ouverture : le compteur se lit par boutique.
-- La table n'a jamais été écrite (aucune route avant F6.3) : NOT NULL d'emblée.
ALTER TABLE "order_dispute" ADD COLUMN "shop_id" UUID NOT NULL;
ALTER TABLE "order_dispute" ADD CONSTRAINT "order_dispute_shop_id_fkey"
  FOREIGN KEY ("shop_id") REFERENCES "shop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "order_dispute_par_boutique" ON "order_dispute"("shop_id", "counts_in_score");

-- RS-2 — un seul dossier non résolu par commande : deux ouvertures simultanées,
-- une seule réussit.
CREATE UNIQUE INDEX "order_dispute_un_ouvert" ON "order_dispute"("order_id")
  WHERE "status" <> 'resolved';

-- RS-6 — résolu ⇔ daté.
ALTER TABLE "order_dispute" ADD CONSTRAINT "order_dispute_resolu_date"
  CHECK (("status" = 'resolved') = ("resolved_at" IS NOT NULL));

-- D2 — un message, ou la proposition de la boutique (mise en avant dans le fil).
ALTER TABLE "dispute_message" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'message';
ALTER TABLE "dispute_message" ADD CONSTRAINT "dispute_message_kind"
  CHECK ("kind" IN ('message', 'proposition'));
ALTER TABLE "dispute_message" ADD CONSTRAINT "dispute_message_texte"
  CHECK (char_length("text") BETWEEN 1 AND 1000);

-- D3 — la trace que les deux parties peuvent produire hors de JP (DP-07) :
-- ajout seul. DELETE est déjà retiré depuis la migration f6 ; UPDATE aussi.
REVOKE UPDATE ON "dispute_message" FROM jp_app;
