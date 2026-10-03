---
'@jp/ui': minor
'@jp/contracts': minor
'@jp/identite': minor
---

# F0.7 — squelette : badge boutique vérifiée

Ce qui décide du badge est posé ; le rendu viendra à l'étape frontend.

- **`@jp/ui`** — `badge()` gagne un cinquième ton, `identity` (le violet de
  `R-Z2`). Sans lui, le badge vérifié aurait été vert, comme un statut « payée ».
  **`verifiedBadge(taille, texte)`** fixe ce ton : aucun des huit emplacements
  ne peut le rendre framboise ou vert. Sa zone touchable fait la cible minimale
  même en petite taille, puisqu'un appui ouvre la feuille explicative.
- **`@jp/contracts`** — `shop.ShopSummarySchema`, **strict** : une réponse qui
  laisserait fuir `verification_status` est rejetée au lieu d'être nettoyée en
  silence par Zod. `shop.toShopSummary` est le seul endroit où s'écrit la règle
  « badge ⇔ `verified` ».
- **`@jp/identite`** — le badge malgache devient « Mpivarotra azo antoka »
  (tranché le 03/10/2026) ; trois libellés pour la feuille, FR et MG. Le texte
  malgache de la feuille est un brouillon à relire.

**Correction de conception** : le mini-plan annonçait un composant
`BadgeVerifie.tsx` dans `packages/ui`, qui ne contient aucun composant React par
décision d'architecture. C'est une primitive ; spec D5 et mini-plan corrigés.
