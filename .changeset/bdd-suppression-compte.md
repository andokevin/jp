---
'@jp/api': minor
---

# F0.11 — base de données : désactivation et suppression de compte

Issue #25.

- Valeur `deactivated` de `user_status`, dans sa propre migration (PostgreSQL
  refuse d'utiliser une valeur d'énumération dans la transaction qui la crée).
- `app_user` gagne `deactivated_at`, `deletion_requested_at`, `deleted_at`.
- **La base tient les promesses** : suppression programmée seulement sur un
  compte inactif ; désactivé ⇔ daté ; **supprimé ⇒ anonyme** (adresse
  `@jp.invalid`, huit colonnes vides) ; supprimé est définitif (déclencheur,
  tous rôles) ; index partiel pour le balayage.
- Le déclencheur F0.6 qui fige un dossier fermé pour minorité admet désormais un
  seul geste : effacer le numéro et le nom déclarés. Rouvrir reste impossible.
- Correctif : `Wallet.solde` → `@map("balance")`, toute lecture de la cagnotte
  échouait depuis l'anglicisation.

Tests : `apps/api/test/compte-schema.test.ts`, 11 tests sur PostgreSQL réel.
