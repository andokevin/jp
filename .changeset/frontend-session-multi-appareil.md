---
---

# F0.2 — frontend : connexion, session longue, multi-appareil

Les deux clients apprennent à faire tourner leur jeton sans rien afficher, et
gagnent les deux écrans que la session longue rend nécessaires : « Appareils
connectés » et « Confirmez que c'est bien vous ».

## Ce que l'utilisatrice doit remarquer : rien

C'est la promesse de R-C2, et elle se mesure à une absence. L'application
s'ouvre, tente sa requête, et si le jeton d'accès a expiré, elle le renouvelle
en silence. Aucune saisie, aucun écran intermédiaire, aucun clignotement vers la
connexion.

Trois pièges se cachent dans ce « rien », et chacun a coûté une décision :

**Un seul rafraîchissement en vol.** Dix requêtes qui échouent ensemble au
retour d'une coupure partagent la même rotation. Sans ce partage, dix rotations
concurrentes partent avec le même jeton, neuf perdent la course, et seule la
grâce de 60 s du serveur évite une déconnexion que personne n'a demandée — on ne
s'appuie pas sur un filet distant pour un défaut local.

**La clé d'idempotence survit au rejeu** *(décision D5)*. Elle est calculée une
fois, avant le premier envoi, et resservie telle quelle après la rotation. Une
clé neuve ferait exécuter l'écriture deux fois côté serveur : sur une commande,
c'est un double achat. Le correctif est structurel — le rejeu ne repasse pas par
le calcul, il ne PEUT donc pas fabriquer une clé neuve.

**Un accès périmé ne ferme pas la session.** Tant que le jeton long vit, la
session est ouverte : c'est la rotation qui prendra le relais au premier 401.
Traiter l'accès expiré comme une fin de session aurait renvoyé à l'écran de
connexion toutes les quinze minutes — exactement ce que F0.2 existe pour éviter.

## Ce qui a bougé de place, et pourquoi

**`ClientApi` quitte `apps/mobile/src/noyau` pour `@jp/identite`.** Le fichier
n'importait rien de React Native : c'était déjà du `fetch` et rien d'autre, et
il n'avait aucun appelant. Le laisser là obligeait `apps/web` à en écrire un
jumeau, avec les mêmes pièges à retrouver un par un — dont celui du `this` de
`fetch`, déjà payé une fois. Une implémentation, une suite de tests, deux
applications.

**Les composants génériques sortent de `features/identite`.** `@jp/ui` ne
contient aucun composant React, seulement des décisions ; les pièces réelles
vivaient dans la fonctionnalité qui les avait écrites en premier. Un écran de
réglages qui serait allé les y chercher aurait couplé deux domaines par leur
mise en page. `PageAuth` reste à l'identité, le reste est promu.

## Deux défauts corrigés au passage

**Le prénom était silencieusement perdu.** Le client d'identité envoyait
`prenom` et `langue` là où le contrat attend `firstName` et `language` ; Zod
ignore les champs inconnus, donc le serveur recevait une inscription sans
prénom, et l'écran suivant le redemandait à chaque connexion. La faute était des
deux côtés à la fois — le hook passait déjà `firstName` à une signature qui
lisait `prenom` — et c'est ce qui la rendait invisible : chaque moitié avait
l'air cohérente avec l'autre. Le test qui l'entérinait a été réécrit.

**La file hors ligne n'était branchée sur rien.** `FileEcritures` savait
empiler et rejouer, `ClientApi` savait envoyer, et rien ne les présentait l'un à
l'autre. La jonction existe désormais, avec la garantie qui la justifie : les
écritures repartent avec la clé d'idempotence du GESTE, pas de l'envoi.

## L'action qui survit au 403

Couper un appareil exige une preuve d'identité récente *(R-C17)*. L'enchaînement
complet est donc : appui → confirmation → 403 → preuve → rejeu. Écrit à la main
dans un écran, il produit toujours le même défaut — l'action est perdue entre le
403 et la preuve, et il faut tout recommencer après avoir tapé son mot de passe.
Elle voyage ici DANS l'état du réducteur, et un test la suit de bout en bout.

L'écran de preuve est monté **conditionnellement**, et c'est ce qui le rend
réutilisable : son état termine sur « fait », et une feuille qui resterait
montée rouvrirait dix minutes plus tard sur un formulaire déjà validé où plus
rien n'est actionnable. Le défaut ne se voit jamais en développement, où la
fenêtre de confiance est toujours ouverte.

## Ce que le web ne fait pas encore, et pourquoi

Le jeton de rafraîchissement du web doit vivre dans un cookie `HttpOnly`
*(décision D7)* : `localStorage` serait lisible par n'importe quelle injection
de script. Le serveur ne sait pas encore poser ce cookie — la route lit le jeton
dans le corps, et rien n'émet de `Set-Cookie`.

La session web tient donc en MÉMOIRE, le temps de l'onglet : la rotation
fonctionne, les deux écrans fonctionnent, et rien n'est écrit nulle part.
Recharger la page déconnecte — ce qui était déjà le comportement, puisque
`LoginScreen` ne rangeait la session nulle part. Aucune régression, et surtout
aucun secret de 90 jours posé dans un stockage lisible par script en attendant
mieux.
