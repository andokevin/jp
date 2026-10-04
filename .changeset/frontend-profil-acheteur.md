---
'@jp/identite': minor
'@jp/ui': minor
'@jp/mobile': minor
---

# F0.5 — frontend : l'écran « Mon profil »

Issue #535.

- **`@jp/identite`** :
  - `http.ts` : l'appel HTTP des clients de domaine, écrit une fois. Le client
    du compte (F0.11) l'utilise désormais ; `AccountRequestFailed` est
    `ApiRequestFailed` sous son ancien nom.
  - `ProfileClient`, `reduceProfile` et ses lectures (`isDirty`, `canSave`,
    `measureErrors`, `invalidSections`, `budgetLabel`…), `useProfile`,
    `PROFILE_LABELS` (FR/MG).
- **`@jp/ui`** : `SWATCHES`, les douze échantillons. La couleur de la coche est
  vérifiée par calcul ; un anneau rend visibles les six échantillons sous 3:1.
- **Mobile** : la route `/profil` et `features/profil/`. Les tailles sont des
  grilles de cases, et toucher à nouveau une case retire le choix. L'écran
  propose cinq silhouettes, cinq tranches de budget, des pastilles de styles
  et des couleurs nommées. Le bouton « Enregistrer » est collé en bas. Un
  refus fait défiler jusqu'à la section fautive et l'annonce. Quitter avec un
  brouillon non enregistré demande confirmation.
- `PageVerification` reçoit un pied ; `ChampTexte` une unité et `onBlur`.

Tests : 29 dans `@jp/identite`, 4 dans `@jp/ui`, 8 sur le mobile. Le malgache
est à faire relire.
