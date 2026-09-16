---
---

# F0.6 — frontend : vérification boutique (KYC)

Le parcours complet côté client, mobile et web. Le backend suit ; le contrat
partagé est écrit, les écrans s'appuient dessus.

## Ce qui a été construit

**Deux champs, un passage de témoin, un écran de statut.** C'est tout ce que JP
affiche : la pièce et le visage se photographient chez le prestataire
*(`DP-17`)*, et **aucune image ne traverse l'application**. Les deux écrans de
capture dessinés en conception n'ont donc pas été écrits — ce qui a été écrit à
la place, c'est le tour du trou, et c'est la partie délicate.

**Un écran, cinq visages, zéro route.** Dépôt, passage de témoin, attente,
reprise, verdict sont des états du même dossier. Une pile de navigation aurait
obligé à décider ce que fait le retour arrière au milieu d'une vérification, et
il n'y a pas de bonne réponse à cette question.

**Quatre statuts, six vues.** L'écart est le point de conception du sprint. « En
cours depuis trente secondes » et « en cours depuis six heures » sont le même
statut — la boutique n'a rien de plus à faire dans un cas comme dans l'autre
*(décision D8)* — mais un écran qui afficherait la même phrase pendant six
heures mentirait. La nuance est calculée dans `viewOf`, pure et testée ; elle
n'existe ni en base, ni dans le contrat.

## Trois pièges du parcours, et ce qui les traite

**On sort de l'application, et le verdict n'arrive pas par la personne.** Il
arrive par un webhook, côté serveur, quelques secondes plus tard. Trois moments
redemandent donc l'état, et aucun ne suffit seul : le retour au premier plan
*(le cas nominal, `AppState`)*, le retour du réseau, et une boucle courte tant
que le dossier est en cours. La boucle s'arrête dès qu'il est décidé — continuer
d'interroger un dossier vérifié dépense de la batterie pour apprendre ce qu'on
sait déjà.

**Le jeton tourne pendant qu'on est chez le prestataire.** Un client qui aurait
capturé le jeton à sa construction enverrait un jeton mort au retour, et l'écran
annoncerait une session expirée à quelqu'un de parfaitement connecté. Le jeton
est donc relu **à chaque requête** — c'est le comportement que vérifie le test
« le jeton change entre deux appels ».

**L'URL du prestataire est un droit au porteur.** Quiconque l'ouvre peut
dérouler la vérification à la place de la personne. Elle vit dans un état local,
le temps d'un écran, et le réducteur l'oublie dès que le navigateur est ouvert.
Elle n'est ni rangée, ni journalisée, ni renvoyée dans une requête.

## Ce que l'économie de données change

La boucle passe de 5 à 30 secondes. Le verdict arrive alors avec jusqu'à une
demi-minute de retard : c'est le prix annoncé de la préférence, et le retour au
premier plan reste immédiat. Sur un forfait prépayé, douze requêtes par minute
ne sont pas neutres.

## Les motifs de refus sont dans le client, pas dans le serveur

L'API ne transmet qu'un **code**. Sans lecteur humain et sans recours
*(`DP-05`, `DP-18`)*, le motif est la seule voie de correction : il doit être
lisible **dans la langue de l'écran**, et un message traduit par le serveur
arriverait dans la langue qu'il a devinée. Les neuf motifs existent en français
et en malgache, chacun nomme le point en défaut **et** l'action à faire. Trois
tests les gardent : aucun ne dit « non conforme », aucun ne dit « erreur
technique », aucun ne nomme le prestataire — du point de vue de la vendeuse,
c'est JP qui vérifie.

Le nom déclaré revient dans la réponse de statut pour cette seule raison : « le
nom que vous avez indiqué (Rasoa Voahangy) ne correspond pas » se corrige, « les
noms diffèrent » ne se corrige pas. C'est une valeur que la personne a tapée
elle-même — rien de ce que porte la pièce n'entre nulle part *(`D3`)*.

## Détails qui ne se voient pas

**Le numéro Mobile Money accepte les trois formes qui circulent** —
`034 12 345 67`, `+261 34 12 345 67`, `261341234567` — et n'est **pas** restreint
aux préfixes des trois opérateurs : le jour où une plage s'ouvre, une
application qui les listait refuse des numéros valides jusqu'à la version
suivante.

**L'écoute du réseau a déménagé** de l'adaptateur F0.1 vers
`noyau/abonnements.ts` : les deux parcours en ont besoin à l'identique, et une
seconde copie aurait divergé au premier correctif.

**La page web de retour n'appelle aucune API et n'annonce aucun verdict.** Elle
dit ce qui s'est passé et renvoie dans l'application. Elle existe parce qu'un
lien `jp://` posé dans une redirection ne s'ouvre pas partout — une page
ordinaire, avec un bouton que la personne actionne, marche dans tous les cas.

## Ce qui n'est pas là

L'écran admin de consultation motivée d'une pièce *(spec §9)* est maquetté mais
pas écrit : `apps/admin` n'a pas encore de coquille React. Et le bouton « Mettre
un article en vente » du verdict n'est rendu que si l'appelant fournit sa
destination — le catalogue est la tranche 1, et un bouton qui ne mène nulle part
est pire que son absence.
