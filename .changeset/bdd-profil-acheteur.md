---
'@jp/api': minor
'@jp/contracts': minor
---

# F0.5 — base de données : le profil acheteur

Issue #532.

- `buyer_profile` gagne onze colonnes, toutes facultatives : tailles haut et bas
  (bande lettre `XS` … `4XL`), pointure (34 à 48), morphologie (énuméré
  `morphology`, cinq silhouettes), budget (`min`/`max`, les deux ou aucun,
  `0 ≤ min ≤ max ≤ 10 000 000`), styles (6 au plus), couleurs (5 au plus),
  tours de poitrine, de taille et de hanches (40 à 200 cm).
- **Quatorze `CHECK`, un par règle** : le nom de la contrainte violée dit quelle
  règle l'a été. La fonction `text_array_sans_doublon` refuse doublons et
  éléments NULL.
- `@jp/contracts` reçoit `profile` : les listes fermées et les bornes. Le test
  `profil-schema.test.ts` lit `pg_constraint` et refuse que la base et le
  contrat divergent.
- `JP_DICTIONNAIRE_DONNEES.md` : `styles` et `couleurs` ne sont plus du `json`.

Tests : `profil-schema.test.ts`, 25 tests sur PostgreSQL réel ; l'anonymisation
F0.11 est vérifiée sur une ligne qui porte les nouvelles colonnes. Migration
testée en aller, retour et ré-aller.
