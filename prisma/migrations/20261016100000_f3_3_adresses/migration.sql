-- F3.3 — carnet d'adresses de livraison (issue #144).
-- Spec : docs/specs/F3.3-adresses.md §2 RD-1, RD-3, §3 D4.
--
-- La table existe (schéma complet), colonnes `label`, `neighborhood`,
-- `landmarks` depuis l'étape anglaise — le schéma Prisma, lui, les lisait
-- encore sous leurs noms français sans `@map` : aucune requête ne passait.
-- Corrigé dans `schema.prisma` avec cette migration. Elle pose ce que la base
-- peut garantir : les longueurs, la forme du numéro, et l'index du carnet.

-- RD-1 — par repères, jamais de code postal. Longueurs comptées en
-- caractères (`char_length`), pas en octets : un « é » compte pour un.
-- Seule exception : l'anonymisation (F0.11) vide le nom et le quartier d'une
-- adresse citée par une commande et la marque supprimée — la ligne reste,
-- son contenu part. Une adresse VIVANTE n'est jamais vide.
ALTER TABLE "address" ADD CONSTRAINT "address_libelle_longueur"
  CHECK (char_length("label") BETWEEN 1 AND 30
         OR ("label" = '' AND "deleted_at" IS NOT NULL));
ALTER TABLE "address" ADD CONSTRAINT "address_quartier_longueur"
  CHECK (char_length("neighborhood") BETWEEN 2 AND 80
         OR ("neighborhood" = '' AND "deleted_at" IS NOT NULL));
ALTER TABLE "address" ADD CONSTRAINT "address_reperes_longueur"
  CHECK ("landmarks" IS NULL OR char_length("landmarks") <= 300);

-- RD-1 — le numéro normalisé de F0.16 : `0` + 9 chiffres, préfixe 032 à 039.
ALTER TABLE "address" ADD CONSTRAINT "address_telephone_forme"
  CHECK ("recipient_phone" IS NULL OR "recipient_phone" ~ '^03[2-9][0-9]{7}$');

-- RD-3, D1 — le carnet : les adresses vivantes d'un compte, les plus
-- récentes d'abord. Partiel : les supprimées n'y entrent plus.
CREATE INDEX "address_carnet_idx" ON "address" ("user_id", "created_at" DESC)
  WHERE "deleted_at" IS NULL;

-- RD-3 (revue) — supprimer, c'est masquer : une commande cite l'adresse
-- (`sales_order.address_id`). La garantie est le retrait du droit, comme
-- pour les autres tables à suppression douce (20260831132712).
REVOKE DELETE ON "address" FROM jp_app;
COMMENT ON TABLE "address" IS
  'SUPPRESSION DOUCE : marquer deleted_at, jamais DELETE. Une commande peut citer cette adresse.';
