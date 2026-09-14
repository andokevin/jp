---
---

# F0.2 — conception : connexion, session longue, multi-appareil

L'étape de conception de F0.2 est faite. Elle ne livre aucun code : deux
spécifications dans `docs/specs/`, et l'alignement des six documents qu'elles
rendaient faux.

## Ce qui a été tranché

**Un jeton d'accès de 15 minutes, opaque et vérifié en base ; un jeton de
rafraîchissement de 90 jours glissants, plafonné à 180.** Pas de JWT : la
révocation doit prendre effet *maintenant* — c'est une boutique qui coupe
l'appareil d'une employée qui part, pas un confort d'acheteuse. Et une liste noire
Redis heurterait « Redis n'est jamais autorité ».

Il faut le dire franchement : **la scission en deux jetons ne fait gagner aucune
requête.** Son gain est la surface d'exposition — un secret de 90 jours qui
traverse chaque appel est une bien plus grosse cible qu'un secret de 15 minutes.

**Le secret est stable, seule la génération tourne.** C'est le point que la
première version de la conception avait faux. Si le secret tournait et qu'on ne
gardait que son empreinte courante, un secret ancien serait *indiscernable d'un
secret inventé* : on ne pourrait rien conclure, et révoquer sur cette base
ouvrirait un déni de service. Secret stable ⇒ l'empreinte authentifie pour
toujours, la génération se compare après.

**Une ligne par appareil, et une table séparée pour les jetons d'accès.** Une ligne
par rotation aurait fait 8 640 lignes par appareil sur 90 jours — mais ce calcul ne
vaut que pour des lignes conservées 90 jours, et un jeton d'accès en vit 15
minutes. La table séparée ne porte pas de colonne de révocation : sa validité se
lit par jointure, donc couper une session invalide tous ses jetons **sans une seule
écriture**.

**Soixante secondes de grâce, mesurées en temps et non en écart de génération.**
Sur un réseau malgache, une réponse de rotation perdue est le cas fréquent ; sans
grâce, on déconnecterait une utilisatrice que personne n'a volée.

**Cinq appareils au maximum ; le sixième évince le moins récemment utilisé.**
Silencieusement — refuser au sixième appareil dresserait un mur au milieu du
parcours d'entrée, exactement ce que F0.1 s'est employé à retirer.

**Une preuve d'identité récente avant toute coupure d'appareil**, et le cahier des
charges gagne deux règles : `R-C17`, une action importante exige une preuve même
sur une session ouverte — le paiement, le retrait et le changement d'adresse la
brancheront à leur tour ; `R-C18`, l'API ne répond qu'aux clients JP. La preuve
ouvre une **fenêtre de dix minutes** portée par la session : on ne redemande pas à
chaque geste d'une même série, et une rotation ne la prolonge jamais. Le mot de
passe n'en est qu'un des deux chemins — il est nullable à dessein, donc un code
reçu par courriel vaut preuve.

## Deux défauts découverts en chemin

**`verifierJeton` est un déni de service sur compte.** Elle révoque toute une
famille de jetons dès qu'un jeton révoqué réapparaît — depuis un hook `onRequest`
global et *non authentifié*. Quiconque ramasse un jeton mort dans un journal ou sur
un téléphone revendu coupe toutes les sessions de sa victime en une requête. Le
défaut est aujourd'hui inatteignable faute de rotation ; F0.2 l'aurait armé. La
vérification redevient une lecture pure, et la détection de réutilisation déménage
sur le seul chemin où le secret est authentifié avant qu'on décide.

**Le nettoyeur de journaux filtre par nom de clé exact.** `jeton` et `token` sont
masqués ; `jetonRafraichissement`, `refreshToken` et `tokenHash` ne le sont pas —
et ce sont exactement les noms que F0.2 fait circuler.

## Ce que ça change dans le dépôt

`docs/specs/` est un dossier neuf, avec son gabarit : les conceptions des
fonctionnalités suivantes s'y rangeront. `plan/EP00-identite.md` §F0.2 devient un
résumé qui renvoie aux spécifications. Le dictionnaire de données, `SOCLE.md`, les
cas d'utilisation, le CDC technique et la conception BDD disaient tous quelque
chose de faux sur la révocation de famille ou sur des routes `/auth/…` qui n'ont
jamais existé.

Le serveur répond aujourd'hui `cors({ origin: true, credentials: true })` —
n'importe quelle origine, avec les identifiants. Inoffensif tant que le jeton
voyage dans un en-tête que seul notre code pose ; **une prise de compte en une page
web** dès qu'il passe en cookie, puisque le navigateur enverrait alors le cookie
tout seul. La liste blanche d'origines est donc livrée **avant** le cookie, et pas
avec lui.
