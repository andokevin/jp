---
'@jp/api': minor
'@jp/contracts': minor
---

# F0.5 — backend : `GET` et `PUT /moi/profil`

Issue #534.

- **`@jp/contracts` → `profile`** : `sizeBand` ramène `38`, `T38`, `EU 38`,
  ` m `, `2XL` à une bande, et rend `null` plutôt que deviner ;
  `pickPreferredSize` donne la taille d'un article dans la bande de la personne,
  écrite comme l'article l'écrit (la présélection du « Je prends », R-J1) ;
  `BuyerProfileSchema` (strict, formulaire entier) et `BuyerProfileResponseSchema`
  (le profil, plus le prénom et la photo en lecture seule).
- **`PUT` remplace tout** : un champ vidé est `null` ou `[]`, un champ absent est
  un 400. Idempotent par nature, sans clé stockée.
- **400 avec `champs`** (`champsFautifs`) : le chemin du champ fautif
  (`mesures.taille`, `budget.min`), pour que l'écran aille à la bonne section.
- Le statut du compte est relu **sous verrou partagé** dans la transaction : un
  `PUT` ne recrée pas de mesures sur un compte que l'anonymisation de nuit vient
  d'effacer.
- La façade `profilAcheteur` est exportée par le module `identite`, pour les
  futurs lecteurs (fil, filtre, « Je prends »).
- Correctif : `PUT` ajouté aux méthodes CORS.

Tests : 33 tests de contrat (échelle, schéma), 11 tests de routes sur
PostgreSQL réel.
