---
'@jp/contracts': minor
'@jp/api': minor
'@jp/mobile': minor
'@jp/i18n': minor
---

V2-7 — « Prévenez-moi quand ça revient » (F7.4).

Sur une fiche, une taille épuisée (barrée) se touche : « Me prévenir ».
L'acheteuse voit son rang sur la liste. Au retour en stock, les demandes
sont servies dans l'ordre d'arrivée et en proportion de ce qui revient :
3 pièces, 3 personnes prévenues ; les suivantes après 30 minutes s'il reste
des pièces. Une seule notification par alerte ; l'appui ouvre la fiche.
« Mes alertes de retour » dans Moi. Balayage chaque minute (file
`alertes-stock`). Migration `20261109100000_retour_stock` : index des
demandes en attente.
