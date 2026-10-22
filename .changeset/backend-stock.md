---
'@jp/api': minor
---

# F1.6 — backend de la gestion de stock

Issue #50. `GET /boutique/stock` (le plus bas d'abord, filtres rupture et
seuil), `PUT /boutique/stock/:id` (quantité cible, motif, stock attendu),
`PUT /boutique/stock/:id/seuil`, `GET /boutique/stock/:id/mouvements`. Le
travail `alertes-stock` notifie la boutique une fois par franchissement de
seuil.
