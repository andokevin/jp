---
'@jp/identite': minor
'@jp/mobile': minor
'@jp/web': minor
---

# F0.8 — frontend : choisir sa langue, à chaud

Issue #540. Un fournisseur de langue à la racine du mobile (choix mémorisé,
détection malgache par défaut, envoi au compte avec attente hors ligne), l'écran
« Langue », la bascule MG / FR sur l'écran de connexion mobile, la bascule web
mémorisée. Correctif : l'inscription envoie enfin `language` et `firstName`,
que le serveur ignorait sous les noms `langue` et `prenom`.
