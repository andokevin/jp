-- F5.2 — statuts de livraison partagés (docs/specs/F5.2-statuts-livraison.md, D2).

-- Le journal des étapes est une trace : ajout seul (comme le grand livre).
REVOKE UPDATE ON "shipment_event" FROM jp_app;

-- Le moyen déclaré : l'un des trois, ou rien (la boutique ne l'a pas dit).
ALTER TABLE "shipment" ADD CONSTRAINT "shipment_moyen_declare"
  CHECK ("declared_method" IS NULL
      OR "declared_method" IN ('coursier', 'transporteur', 'main_propre'));

-- Le tableau de la boutique : ce qui reste à préparer ou à expédier.
CREATE INDEX "shipment_a_expedier" ON "shipment"("shop_id", "status")
  WHERE "status" IN ('preparing', 'shipped');
