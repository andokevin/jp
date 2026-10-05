-- F1.2 — variantes taille × couleur, stock par variante (issue #42).
-- Spec : docs/specs/F1.2-variantes.md (RV-1, RV-6, D3).

-- RV-6 — une variante retirée de la grille est archivée, jamais supprimée :
-- une ligne de commande, un panier, un mouvement la citent.
ALTER TABLE "variant" ADD COLUMN "archived_at" TIMESTAMPTZ(6);

-- D3 — une variante archivée ne garde ni stock ni réservation. Le service
-- ramène le stock à zéro par un mouvement AVANT d'archiver ; la base refuse
-- l'inverse, même en cas de bogue.
ALTER TABLE "variant"
  ADD CONSTRAINT "variant_archivee_vide"
  CHECK ("archived_at" IS NULL OR ("stock_quantity" = 0 AND "reserved_quantity" = 0));

-- RV-1 — les bornes du contrat (SIZE_MAX, COLOR_MAX). `taille_unique` tient
-- dans 20 caractères ; une couleur vide reste permise (« sans couleur »).
ALTER TABLE "variant"
  ADD CONSTRAINT "variant_taille_longueur"
  CHECK (char_length("taille") BETWEEN 1 AND 20);
ALTER TABLE "variant"
  ADD CONSTRAINT "variant_couleur_longueur"
  CHECK (char_length("couleur") <= 30);
