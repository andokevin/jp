---
---

# F0.6 — conception : vérification boutique (KYC) chez Didit

L'étape de conception de F0.6 est faite. Aucun code : deux spécifications dans
`docs/specs/`, et la liste des documents qu'elles rendent faux.

## Ce que le prestataire fait — et le trou qu'il laisse

**Didit fait trois choses** : authenticité du document et extraction des champs,
vivacité et concordance du visage, filtrage AML. **Il ne recoupe aucun registre
malgache**, et surtout il ne sait pas dire à qui appartient un compte Mobile
Money.

Or `R-V2` exige la concordance entre le nom de la pièce et **le titulaire du
compte Mobile Money**, et `UC-52` fait comparer « les trois points séparément ».
**Le troisième point n'est pas vérifiable.** Il est ramené à ce qui l'est : la
personne déclare le nom du titulaire, le prestataire le confronte à la pièce. Cela
prouve que la déclaration est cohérente, pas que le compte lui appartient. `R-V2`
est donc affaiblie sciemment — ce qui la satisferait vraiment, c'est une API
d'opérateur ou un crédit d'épreuve de 1 Ar, et les deux appartiennent à l'épique
paiement.

## Ce qui a été tranché

**Flux hébergé par le prestataire, pas d'API découpée.** Les API `id-verification`
/ `passive-liveness` / `face-match` supposent que *nous* capturions les images,
donc que nous les recevions, les chiffrions, les purgions. Le flux hébergé
supprime ce passif : **aucune image ne traverse jamais l'API JP**. Ce qu'on perd
est réel — deux des cinq écrans dessinés ne sont plus les nôtres, ni le cadrage,
ni la compression avant envoi, ni vraisemblablement la langue.

**Le webhook est un signal, jamais une source de vérité.** À réception d'un
`status.updated` valide, on ne lit pas le corps : on empile un travail qui relit
`GET /decision/` et décide là-dessus. Trois choses tombent d'un coup — l'ordre
d'arrivée n'a plus d'importance, un rejeu est sans effet, et un webhook perdu
n'est plus un dossier bloqué. Didit abandonne après deux réessais : sans cela, un
incident de trente minutes laisserait des dossiers gelés pour toujours.

**La signature se vérifie sur les octets bruts**, `X-Signature-V2` en secours,
`X-Signature-Simple` refusée. `V2` oblige à resérialiser un JSON déjà analysé —
et deux implémentations n'écrivent pas un caractère accentué de la même façon.
Une comparaison qui dépend de la sérialisation tombe un jour, sur un nom malgache,
en production. Le dépôt n'a aujourd'hui aucun `addContentTypeParser` : il en faut
un, **restreint à cette route**, sinon les octets sont perdus avant qu'on les
voie.

**Rien de ce que porte la pièce n'entre en base.** Ni nom, ni date de naissance,
ni numéro, ni adresse, ni URL d'image : le verdict est lu en mémoire, on n'écrit
que des booléens, des codes et un motif. Une base qui ne porte pas l'information
ne peut pas la perdre. `R-V5` — « les pièces sont chiffrées » — est donc
satisfaite **par l'absence**, ce qui est plus fort que par la clé.

**L'empreinte anti-redépôt porte sur le numéro de pièce, pas sur les octets de
l'image.** Une même CIN photographiée deux fois donne deux empreintes de fichier
différentes : l'empreinte d'image ne détecte que le fraudeur le moins soigneux.
HMAC et non condensat nu, parce que l'espace des numéros de CIN est petit et se
retrouve par force brute.

**« En revue » et « abandonné » ne sont pas des états produit.** L'un est interne
au prestataire, l'autre est presque toujours une batterie vide ou un appel
entrant. Les projeter tous deux sur « en cours » évite une valeur d'énumération,
une migration, un libellé et un cas dans chaque `switch` — pour dire à la boutique
quelque chose qu'elle ne peut pas utiliser. La nuance est portée par la
**tentative** et par le temps écoulé : l'écran d'attente change de phrase au-delà
de cinq minutes, sans que l'état change.

**Un `Approved` du prestataire n'accorde rien tout seul.** Trois contrôles JP
passent après : majorité recalculée dans le dépôt — le flux porte déjà une règle
d'âge, mais elle se change d'un clic dans une console que personne n'audite —,
unicité de la pièce, concordance des noms. La minorité est évaluée en premier :
c'est le seul refus définitif, il doit l'emporter sur un motif réparable.

## Deux pièges rencontrés en chemin

**`identity_document` décrivait un monde qui n'existe plus** — `url_chiffree`,
empreinte de fichier, une ligne par face de pièce. Elle part, et son énumération
avec.

**Le piège de `ALTER DEFAULT PRIVILEGES` a déjà mordu deux fois** dans ce dépôt.
Ici il coûte cher : une empreinte effaçable, c'est `R-V6` contournable en une
requête — un mineur refusé redépose sous un autre compte et passe.
`identity_fingerprint` porte donc son propre `REVOKE UPDATE, DELETE`, dans sa
propre migration.

## Ce qui reste ouvert

**Un refus AML n'a pas de voie de recours.** `DP-05` supprime l'instruction
humaine ; un homonyme — et les homonymes sont nombreux — ferme une boutique
définitivement, avec un motif qu'on ne peut pas détailler sans apprendre au
fraudeur ce qu'on a vu. La spécification propose une adresse de contact et un
numéro de dossier : **c'est une exception à `DP-05`, elle doit être arbitrée, pas
glissée.**

**La langue du parcours.** `fr` est disponible chez le prestataire, `mg` reste à
confirmer. Si le malgache n'est pas possible, la seule étape en français d'un
produit bilingue est celle où l'on demande une pièce d'identité.
