---
'@jp/contracts': minor
'@jp/api': minor
'@jp/mobile': minor
'@jp/i18n': minor
---

V2-10 — la promotion boutique (F7.22, F7.8, F7.23, F7.26).

Mes articles › Promotions › Nouvelle promotion : pourcentage, montant par
article ou livraison offerte (avec un minimum facultatif), tout de suite ou
programmée (demain ou après-demain 8 h), de 1 à 30 jours, sur toute la
boutique ou une sélection (une catégorie côté API). Avant de lancer, la
boutique voit le net sur son article le plus cher, commission déduite
(R-U10), et ce qui ne bougera pas. Au-delà de 50 %, elle confirme (R-U12).

La remise est posée sur les articles pendant la période : le prix affiché
partout est le prix payé (R-U2), et la ligne de commande garde la promotion
(R-U7). Un article déjà dans une promotion plus avantageuse qui dure la
garde (F7.26). Le travailleur `fin-promotions` démarre les promotions
programmées (une seule notification, R-U3), applique la promotion aux
articles publiés depuis, et rend les prix à la fin (R-U11). La livraison
offerte s'affiche au panier (« Plus que 5 000 Ar ») et est figée sur la
commande (`shipping_discount`) ; la boutique la paie.

Les abonnées sont prévenues au lancement (« Miora : −20 % »), au plus une
fois par boutique et par 24 h. Au-delà de trois promotions dans la journée,
elles reçoivent un seul message regroupé (R-U4). La boutique voit les
prévenues, les ouvertures, les commandes et les ventes de chaque promotion.
La vitrine annonce les promotions en cours. Dix promotions au plus en même
temps.
