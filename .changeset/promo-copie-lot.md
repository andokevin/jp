---
'@jp/contracts': minor
'@jp/api': minor
'@jp/mobile': minor
'@jp/i18n': minor
---

V2-2 — la boutique met un article en promotion, le duplique, ou crée tout un
arrivage d'un coup.

- **Promotion (F1.9)** : un prix promotionnel et une durée (1 à 30 jours). Le
  prix barré est le prix d'avant, jamais saisi ; la remise est calculée par le
  serveur. La vignette, la fiche, le panier montrent le prix payé, le prix
  barré et « −20 % ». À la fin, le prix d'avant revient tout seul (travailleur
  `promotion-programmee`, chaque minute).
- **Duplication (F1.8)** : une copie en brouillon, avec les photos (mêmes
  fichiers), la fiche et les tailles, quantités à zéro.
- **Création en lot (F1.3)** : jusqu'à 30 photos, un brouillon par photo avec
  un prix de départ commun, puis une file de complétion « 7 sur 30 » qui
  reprend la saisie précédente.

Migration `20261106100000_promo_article` : colonne `article.promo_ends_at`,
deux `CHECK` sur le prix barré, un index partiel.
