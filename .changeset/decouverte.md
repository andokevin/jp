---
'@jp/api': minor
'@jp/contracts': minor
'@jp/mobile': minor
---

# La découverte sur l'accueil

`GET /decouverte` (public, `discovery` dans `@jp/contracts`) : les boutiques
vérifiées qui ont quelque chose en ligne, les catégories de premier niveau non
vides, et les nouveautés disponibles, paginées et filtrables par catégorie. Un
article n'est montré qu'en ligne, en stock, chez une boutique vivante, non
gelée et qui peut encaisser.

Mobile : sous « Découvrir », des puces de catégorie, les cartes des boutiques
(trois aperçus, badge vérifié) et une grille de deux colonnes avec « Voir
plus ». Chargement, hors ligne, erreur et vide ont chacun leur phrase. On tire
pour actualiser.
