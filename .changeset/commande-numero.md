---
'@jp/contracts': minor
'@jp/i18n': minor
'@jp/api': minor
'@jp/mobile': minor
---

# F3.7 — création de commande et numéro

`POST /commandes { shopId, addressId }` (clé d'idempotence) : une commande
par boutique, reprise du groupe du panier, prix, frais et commission figés,
numéro lisible par séquence (« #1042 »), lignes liées à leurs réservations.
Machine à états `commande/machine.ts` : toute transition non listée est
refusée. `GET /commandes`, `GET /commandes/:id`. Mobile : « Commander » par
boutique dans le panier, écran « Ma commande », liste « Mes commandes ».
