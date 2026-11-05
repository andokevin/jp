-- Lot R — les retraits demandés par les boutiques (« Retirer » dans « Mon argent »).
-- L'argent réel est sur le compte du prestataire de JP ; l'équipe vire depuis
-- son espace, puis inscrit la référence. Tant qu'un retrait est demandé, son
-- montant n'est plus disponible : deux demandes ne dépensent pas le même argent.
CREATE TYPE "withdrawal_status" AS ENUM ('requested', 'paid', 'refused');

CREATE TABLE "withdrawal" (
    "id" UUID NOT NULL,
    "shop_id" UUID NOT NULL,
    "requested_by" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "msisdn" TEXT NOT NULL,
    "status" "withdrawal_status" NOT NULL DEFAULT 'requested',
    "reference" TEXT,
    "refused_reason" TEXT,
    "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_at" TIMESTAMPTZ(6),
    "refused_at" TIMESTAMPTZ(6),

    CONSTRAINT "withdrawal_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "withdrawal_shop_id_requested_at_idx" ON "withdrawal"("shop_id", "requested_at" DESC);

ALTER TABLE "withdrawal" ADD CONSTRAINT "withdrawal_shop_id_fkey"
  FOREIGN KEY ("shop_id") REFERENCES "shop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "withdrawal" ADD CONSTRAINT "withdrawal_requested_by_fkey"
  FOREIGN KEY ("requested_by") REFERENCES "app_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Un seul retrait en cours par boutique : le second appui, ou une seconde
-- personne de l'équipe, se heurte à la base, pas seulement au code.
CREATE UNIQUE INDEX "withdrawal_un_en_cours" ON "withdrawal"("shop_id") WHERE "status" = 'requested';

ALTER TABLE "withdrawal" ADD CONSTRAINT "withdrawal_montant_positif" CHECK ("amount" > 0);

-- Chaque statut a exactement ses champs : un retrait versé a sa référence et
-- sa date, un retrait refusé son motif ; un retrait en cours n'a ni l'un ni l'autre.
ALTER TABLE "withdrawal" ADD CONSTRAINT "withdrawal_statut_coherent" CHECK (
  ("status" = 'requested' AND "reference" IS NULL AND "paid_at" IS NULL
     AND "refused_reason" IS NULL AND "refused_at" IS NULL)
  OR ("status" = 'paid' AND "reference" IS NOT NULL AND "paid_at" IS NOT NULL
     AND "refused_reason" IS NULL AND "refused_at" IS NULL)
  OR ("status" = 'refused' AND "refused_reason" IS NOT NULL AND "refused_at" IS NOT NULL
     AND "reference" IS NULL AND "paid_at" IS NULL)
);

-- L'historique des retraits ne s'efface pas.
REVOKE DELETE ON "withdrawal" FROM jp_app;
