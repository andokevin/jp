---
'@jp/api': minor
---

# F0.7 — backend : le résumé de boutique, porte unique

`SELECT_RESUME_BOUTIQUE` et `resumeBoutique`, exportés par la façade
`modules/identite` : la seule façon de faire sortir une boutique de l'API. Le
`select` se pose dans le `findMany` d'une liste ou l'`include` d'une relation,
donc le badge arrive avec la boutique, sans requête par vignette. La projection
délègue à `toShopSummary` : la règle « badge ⇔ `verified` » ne s'écrit qu'une
fois, partagée avec les clients.

**Test transverse** : seul le module `identite` lit `verificationStatus`. Aucune
route publique ne rend encore de boutique ; le test porte donc sur le code et
attrapera la première route du catalogue qui sélectionnerait le statut brut.
Vérifié dans les deux sens.

Test sur base réelle : quatre statuts, schéma strict respecté, 50 boutiques
résumées en une requête.
