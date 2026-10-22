---
'@jp/contracts': minor
'@jp/api': minor
'@jp/mobile': minor
---

# F3.1 / F3.2 — le panier et son récapitulatif

`GET /panier?adresse=` : les réservations actives du compte groupées par
boutique, frais de livraison par boutique (F3.5) et totaux calculés par le
serveur, en entiers d'ariary ; `null` tant qu'un frais est inconnu. Contrat
`cart`. Mobile : écran « Mon panier » (adresse du carnet, minuteurs, retrait,
lignes expirées à reprendre), lien depuis l'accueil, « Payer » de la feuille
« Je prends ».
