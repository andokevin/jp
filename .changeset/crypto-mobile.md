---
'@jp/mobile': patch
'@jp/identite': patch
---

# « Pas de connexion » sur un téléphone connecté

React Native n'a pas de `crypto` global : `crypto.randomUUID()`, qui tire les
clés d'idempotence, levait avant l'envoi, et le client d'identité affichait
« pas de connexion » sans qu'aucune requête parte. L'application pose
`crypto.randomUUID` et `crypto.getRandomValues` depuis `expo-crypto` au
démarrage, et le client d'identité construit ses en-têtes hors du `try` : seule
une erreur de `fetch` est une coupure.
