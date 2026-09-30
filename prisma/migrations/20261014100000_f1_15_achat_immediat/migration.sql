-- F1.15 — achat immédiat depuis la fiche, hors direct (issue #71).
-- Spec : docs/specs/F1.15-achat-immediat.md §2 RA-2, RA-9.
--
-- `sales_order.origin`, `sales_order.live_stream_id` et `reservation.origin`
-- existent déjà (schéma complet, étape 8) : rien à ajouter pour l'origine.

-- RA-2 — la propriétaire peut couper l'achat depuis la fiche ; vrai par
-- défaut. La colonne EXISTE : c'est l'`achat_direct_actif` du mini-plan,
-- renommée par erreur `live_purchase_enabled` à l'étape 2b4 (« achat direct »
-- traduit par « live » — or il s'agit de l'achat IMMÉDIAT, hors direct). Aucun
-- code ne la lisait. On lui rend le nom de ce qu'elle porte ; valeurs et
-- défaut (vrai, non nul) sont conservés.
ALTER TABLE "article" RENAME COLUMN "live_purchase_enabled" TO "direct_purchase_enabled";

-- RA-9 (R-H8) — les deux délais d'acceptation sont des réglages
-- (`setting`), semés par `prisma/seed.mts` depuis `@jp/contracts` : aucune
-- colonne.
