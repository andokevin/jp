---
'@jp/api': minor
'@jp/contracts': minor
'@jp/i18n': minor
---

# F0.11 — backend : désactivation et suppression de compte

Issue #27.

- **Cinq routes** : `GET /moi/compte`, `POST /moi/desactivation`,
  `POST /moi/reactivation`, `POST /moi/suppression` (fenêtre de confiance
  exigée, 409 avec les blocages), `DELETE /moi/suppression`.
- **L'anonymisation**, table par table (spec §4), dans une transaction par
  compte, en SQL qui nomme les colonnes réelles.
- **Un balayage chaque nuit** (file `suppression-compte`, la huitième) : pages
  par curseur, blocages re-vérifiés, report plutôt qu'annulation.
- La règle du mot de confirmation vit dans `@jp/contracts`, partagée avec l'écran.
- Quatre messages d'erreur en/fr/mg.

## Pourquoi ces choix

- **SQL à la main** : plusieurs tables ont divergé de leur modèle Prisma ; un
  appel Prisma y échouerait au moment de l'anonymisation.
- **Balayage plutôt que travail retardé** : une demande annulée laisserait un
  travail orphelin dans Redis ; la date est en base.
- **Curseur plutôt que `LIMIT`** : cent comptes reportés bloqueraient les suivants
  pour toujours.

Tests : 68 sur PostgreSQL réel — blocages, avant/après de chaque table,
conservation des écritures, report, idempotence, pagination, routes, débit.
