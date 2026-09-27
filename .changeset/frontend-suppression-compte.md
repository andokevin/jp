---
'@jp/identite': minor
'@jp/mobile': minor
'@jp/ui': minor
---

# F0.11 — frontend : « Mon compte », désactivation, suppression programmée

Issue #28. Quatre écrans mobiles — Mon compte, Désactiver, Supprimer,
Suppression programmée —, le bandeau « compte désactivé » et la modale de preuve
d'identité, d'après `docs/design/F0.11-suppression.md`.

## Ce qui a été construit

- **`@jp/identite`** : les libellés `ACCOUNT_LABELS` (fr/mg), le client
  `AccountClient`, la machine `reduceAccount` et ses lectures pures
  (`homeViewOf`, `daysLeft`, `consequenceLines`, `blockerCards`,
  `canSubmitDeletion`…), et le hook `useAccount` qui rejoue la suppression
  après la preuve d'identité, sans faire retaper le mot.
- **`@jp/ui`** : le jeton `COLORS.dangerPressed` (`#991B1B`), testé à 4,5:1.
- **`@jp/mobile`** : la pile `app/compte/` (un seul état partagé par les quatre
  écrans), le bandeau sur l'accueil, l'adresse du compte rangée et effacée avec
  le jeton.

## Pourquoi ces choix, et pas d'autres

- **Un fournisseur de contexte** plutôt qu'un hook par écran : sinon le 202 de
  « Supprimer » ne serait pas vu par « Suppression programmée ».
- **Les écrans suivent l'état** au lieu d'attendre la réponse : un seul chemin
  pour le 202 direct, le 202 après preuve et la suppression demandée ailleurs.
- **Le statut HTTP remonte** avec l'enveloppe : 403, 409 et 404 n'appellent pas
  le même geste, et un 5xx sans corps n'est pas un refus métier.
- **La règle du mot vient du contrat** (`account.confirmationValide`) : le
  bouton s'active avec exactement la règle que le serveur applique.

Détail — fichiers, ordre d'exécution, décisions et écarts — dans la spec §11.
