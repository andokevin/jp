---
'@jp/contracts': minor
'@jp/api': minor
'@jp/mobile': minor
'@jp/i18n': minor
---

V2-12 — les promotions réservées à un palier (F7.24) et les codes
personnels (F7.9).

Nouvelle promotion › Pour : « Tout le monde » ou « Clientes Or et plus ».
Une offre réservée n'est jamais posée sur l'article : son prix dépend de
qui regarde. La cliente éligible voit SON prix sur la fiche (« Votre prix
cliente Or : 40 000 Ar », réponse jamais mise en cache partagé), au panier
(« Offre clientes Or − 10 000 Ar ») et sur sa commande ; les autres la
voient grisée (« Clientes Or : 40 000 Ar ») avec ce qui leur manque. Les
clientes éligibles sont prévenues, nommément. Le palier est relu à la
commande : perdu depuis le panier, la remise saute sans faire échouer la
commande (R-U5). Une seule remise par ligne, la plus avantageuse entre
l'offre de palier et la réduction de parrainage (R-U7).

Fiche cliente › Envoyer un code : 500 à 200 000 Ar, valable 7, 30 ou 90
jours, notifié à la cliente, posé tout seul sur sa prochaine commande chez
la boutique, après le bon de parrainage, sans jamais rendre une commande
gratuite ; rendu si la commande est annulée (R-U6). La vitrine rappelle à
la cliente ses codes et les offres de palier.

Qui paie : `sales_order.shop_discount` est la part des remises payée par
la boutique (offre de palier, code) ; JP ne paie au grand livre que le
parrainage. Chaque remise est nommée sur la commande (R-U8).
