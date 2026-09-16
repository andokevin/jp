---
---

# F0.2 — backend : connexion, session longue, multi-appareil

La rotation du jeton de rafraîchissement, les cinq routes de session, et la
migration qui les porte. On ouvre l'application et on est déjà connecté, sur
cinq appareils au plus, et on peut couper à distance un appareil qu'on n'a plus.

## Le modèle, en une phrase

**Une ligne par appareil, et non une par rotation.** Le secret est stable pour
la vie de la session ; seule la génération tourne. C'est le point le plus
contre-intuitif du sprint, et la première rédaction de la conception s'y était
trompée : si le secret tournait, un secret de génération N−3 serait
indiscernable d'un secret inventé — les deux ne correspondent à rien en base. On
ne pourrait donc rien conclure, et révoquer sur cette base rouvrirait un déni de
service déclenchable avec n'importe quelle chaîne au hasard.

Avec un secret stable, `hash(secret)` authentifie **pour toujours**, la
génération se compare **après** authentification, et la détection de rejeu
devient exacte sans conserver le moindre historique.

## Deux défauts existants, corrigés parce que F0.2 les armait

**`verifierJeton` était un déni de service sur compte.** Elle révoquait toute
une famille de sessions depuis un hook `onRequest` global et non authentifié :
quiconque ramassait un jeton mort — un journal, un vieux téléphone revendu — y
coupait toutes les sessions de la victime en une requête, sans compte. Le défaut
était inatteignable tant qu'aucune famille ne comptait plus d'une ligne ; la
rotation l'aurait rendu exploitable. Elle est devenue une **lecture pure**.

**Le nettoyeur de journaux filtrait par nom de clé exact.** `jeton` et `token`
étaient retirés ; `jetonRafraichissement`, `refreshToken`, `tokenHash` et
`refreshSecretHash` passaient en clair — exactement les noms que F0.2 fait
circuler. Il compare désormais par sous-chaîne, insensible à la casse. `code`
reste en correspondance exacte, sinon `codeErreur` deviendrait illisible dans un
journal, et `codeRetrait` est ajouté nommément parce que c'est un secret, lui.

## Ce que la migration M1 apporte

Six colonnes sur `session`, le renommage de `token_hash` en
`refresh_secret_hash`, et une table `access_token` qui **ne porte pas de
`revoked_at`** : sa validité se lit par jointure sur la session. Révoquer une
session invalide donc tous ses jetons d'accès sans écriture et sans délai —
c'est ce qui rend tenable le choix d'un jeton opaque, et c'est le parcours « une
employée part » qui l'exige.

La table porte son propre `REVOKE UPDATE`. L'`ALTER DEFAULT PRIVILEGES` de la
migration `socle` accorde tous les droits à `jp_app` sur **toute table future** —
le fichier le documente lui-même comme « le piège de ce dispositif ». Un jeton
d'accès ne se modifie jamais.

`family` survit à M1 : avec une ligne par appareil elle vaudrait toujours `id`,
mais la retirer pendant qu'une API tourne ferait tomber le code en place. C'est
M2 qui la retirera.

## Ce qui a été tranché en chemin

**Pas de bascule en deux temps.** La conception prévoyait de livrer la rotation
en gardant un jeton d'accès de 90 jours, puis de basculer à 15 minutes. Aucun
client n'est déployé et la migration révoque toutes les sessions F0.1 : il n'y a
personne à ménager. La durée reste néanmoins une **variable d'environnement**,
parce que c'est le seul moyen de remonter le service sans déployer si un client
ne sait pas rafraîchir.

**`origin: true` disparaît.** Le serveur répondait « n'importe quelle origine, et
avec les identifiants ». Tant que le jeton voyageait dans un en-tête posé par
notre seul code, c'était mou sans être exploitable — un site tiers ne connaît pas
le jeton. Un cookie, lui, le navigateur l'envoie tout seul, et F0.2 en pose un
côté web. La liste blanche est donc posée **avant** le cookie, pas après.

Ce qu'elle ne protège pas, et qu'il ne faut pas croire : l'application mobile
n'envoie aucune origine, CORS ne s'applique ni à elle, ni à `curl`, ni à un
script. Une liste blanche n'est pas un contrôle d'accès à l'API.

**Une troisième finalité `reverify` pour le code OTP.** Réutiliser `login`
marchait, mais le débit et l'audit auraient mélangé « je me connecte » et « je
prouve qui je suis » — or c'est cette seconde question qu'on posera en premier
après une coupure contestée.

## Ce qu'on perd, et qu'on assume

Une lecture en base par requête, puisque le jeton d'accès est opaque. Une
reconnexion forcée deux fois par an, plafond absolu oblige. Une coupure
silencieuse au sixième appareil — refuser dresserait un mur au milieu du parcours
d'entrée. Et un faux positif structurel : une sauvegarde de trousseau restaurée
sur un second téléphone fait tourner la même chaîne depuis deux appareils, et
provoque une déconnexion inexpliquée, une fois. Le distinguer d'un vol
demanderait de faire confiance à un identifiant d'appareil — c'est-à-dire à une
donnée que l'appareil fournit, donc qu'un voleur fournit aussi.
