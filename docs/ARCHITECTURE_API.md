# Architecture du back-end JP — référence

> **À qui ce document s'adresse** : une personne ou un agent qui va écrire du
> code dans `apps/api/` sans avoir lu le dépôt. Il donne le rôle de chaque
> dossier, de chaque paquet et de chaque fichier, les règles qui ne se
> devinent pas, et l'état réel d'avancement. Il ne contient pas de code.
>
> Source de vérité : le dépôt au 16/09/2026. En cas de désaccord entre ce
> document et le code, c'est le code qui a raison.

---

## 1. Ce qu'il faut savoir avant tout le reste

**Un seul service, modulaire. Pas de micro-services.** À cette taille d'équipe,
le coût de coordination dépasserait le gain d'isolation.

**Presque rien n'est implémenté.** C'est le fait le plus important de ce
document, et celui qu'on découvre autrement en perdant une journée :

| Zone | État |
|---|---|
| `plateforme/` (11 fichiers) | **réel et éprouvé** — ~1 600 lignes |
| `modules/identite/` | **réel** — ~970 lignes, 4 routes F0.1 + 5 routes F0.2 |
| `modules/univers/` | **partiel** — ~170 lignes, surtout des constantes |
| Les **15 autres modules** | **squelettes** — 6 fichiers de ~11 lignes chacun, rien que des en-têtes de documentation |
| `observabilite/`, `temps-reel/`, `jobs/` | réels, mais sans appelant métier |

Un module « squelette » a déjà ses six fichiers et son en-tête décrivant son
rôle, ses règles métier et ses dépendances. **Écrire un module, c'est remplir
ces fichiers, pas en créer.**

**La langue.** Le code, les identifiants et les commentaires sont en français ;
les tables et colonnes SQL sont en anglais (`user`, `session`, `access_token`) ;
les clés JSON du contrat API sont mixtes — héritage assumé, documenté dans
`packages/contracts/src/auth.ts`.

**Les commentaires portent le raisonnement.** Le dépôt écrit *pourquoi* une
décision a été prise et *ce qu'elle coûte*, pas ce que fait la ligne suivante.
Un fichier de 100 lignes peut en compter 60 de commentaire, et c'est voulu. Un
code sans ces commentaires sera refusé en revue.

---

## 2. La carte

```
jp/
├─ apps/
│  ├─ api/          Fastify 5 · le back-end — CE DOCUMENT
│  ├─ mobile/       React Native / Expo
│  ├─ web/          React + Vite — vitrine publique
│  └─ admin/        React + Vite — tableau de bord interne
├─ packages/        partagés ENTRE APPLICATIONS (traversent le réseau)
│  ├─ contracts/    schémas Zod — source unique du contrat API
│  ├─ i18n/         catalogues de messages EN / FR / MG
│  ├─ identite/     le parcours d'authentification, sans écran
│  ├─ money/        l'Ariary en entiers
│  └─ ui/           jetons de design, primitives, les quatre états
├─ prisma/          schema.prisma + 35 migrations SQL écrites à la main
├─ docs/            conception, spécifications, ce document
├─ plan/            les mini-plans par épique (EP00 à EP21)
└─ scripts/         vérifications d'architecture, de contrat, de couverture
```

### Les trois cercles de partage — la distinction qui compte

Deux choses s'appellent « partagé », et les confondre est l'erreur classique :

- **`packages/`** est partagé **à travers le réseau**. Ce qui y vit doit être
  identique des deux côtés du câble : le serveur valide avec, le mobile infère
  ses types depuis. **Un paquet partagé ne connaît aucune application.**
- **`apps/api/src/plateforme/`** est partagé **à l'intérieur du serveur**. C'est
  la réponse à « de quoi les 17 modules ont-ils tous besoin, que pourtant aucun
  ne possède ? ».
- **`apps/api/src/modules/`** est le métier. Un domaine, un dossier, toujours
  les mêmes six fichiers.

---

## 3. Les quatre règles de dépendance

**Elles ne sont pas des conventions : elles sont dans `eslint.config.mjs` et
font échouer l'intégration continue.** `pnpm archi` les éprouve dans les deux
sens — un import qui doit passer, un import qui doit être refusé.

| # | Règle | Fichier concerné |
|---|---|---|
| 1 | Un paquet partagé ne connaît **aucune application** | `packages/**` ne peut importer `apps/**` |
| 2 | Un paquet partagé ne connaît **aucun moteur de rendu** | `react-dom` et `react-native` interdits ; `react` permis, en `peerDependencies` |
| 3 | **La plateforme ne dépend d'aucun module métier** | `apps/api/src/plateforme/**` ne peut importer `**/modules/**` |
| 4 | **Un module n'entre pas dans les entrailles d'un autre** | `repository`, `routes`, `erreurs` d'un autre module sont interdits — on passe par son `index.ts` ou par un événement |

**La flèche va dans un seul sens** : un module appelle la plateforme autant
qu'il veut, l'inverse est impossible. Si la plateforme connaissait `identite`,
elle ne serait plus réutilisable par les seize autres.

**Corollaire pratique** : un mécanisme dont un deuxième domaine aurait besoin va
dans `plateforme/`. Le test pour trancher : « est-ce que ça a un sens produit en
soi ? » — « un jeton tourne » n'en a pas, c'est un mécanisme ; « une boutique est
vérifiée » en a un, c'est du métier.

---

## 4. Le chemin d'une requête

```
requête HTTP
  │
  ├─ hook onRequest  (plateforme/serveur.ts)      ← GLOBAL, sur TOUTE requête
  │     jetonDepuisEnTete → verifierJeton          ← plateforme/auth.ts
  │     pose req.identite (ou null) et req.contexte
  │     ⚠ AsyncLocalStorage n'est PAS encore ouvert ici
  │
  ├─ hook preHandler                              ← ouvre AsyncLocalStorage
  │     à partir d'ici, contexte() rend le contexte courant
  │
  ├─ route     (modules/<domaine>/routes.ts)      validation Zod, AUCUNE logique
  │     exigerIdentite(req.identite)              ← lève 401 si absente
  │     limiteur.verifier(...)                    ← débit
  │     executerUneSeuleFois(...)                 ← idempotence, si écriture
  │
  ├─ service   (modules/<domaine>/service.ts)     logique, transactions, invariants
  │     mesurer(...) · journaliser(...)           ← observabilité et audit
  │
  ├─ dépôt     (modules/<domaine>/repository.ts)  les seules requêtes SQL du domaine
  │
  └─ setErrorHandler (plateforme/serveur.ts)      une SEULE sortie pour les erreurs
```

**Le contrôle d'identité est NON BLOQUANT.** Le hook global pose `req.identite`
à `null` quand il n'y a pas de jeton ; c'est **chaque route** qui décide si
l'absence de compte est une erreur. Une visiteuse qui parcourt le catalogue ne
reçoit jamais 401.

**Le hook global n'écrit JAMAIS en base.** Cette règle a été payée : la version
précédente de `verifierJeton` révoquait des sessions depuis ce hook non
authentifié, ce qui en faisait un déni de service sur compte déclenchable par
quiconque ramassait un jeton mort.

---

## 5. `apps/api/src/` — fichier par fichier

### Racine

| Fichier | L. | Rôle |
|---|---|---|
| `index.ts` | 8 | La **façade** du paquet. Importé par d'autres, ne démarre rien. |
| `main.ts` | 91 | Le **point d'entrée**. Jamais importé, exécuté. Le seul fichier autorisé à **décider** : quelle base, quel port, quelles origines, quels modules. Il assemble, il ne calcule jamais. Lit et valide `PORT`, `HOST`, les origines CORS et la durée du jeton d'accès — **au démarrage**, pour qu'une variable fautive arrête le service au lieu de casser la première requête. |
| `serveur.ts` | 47 | **L'inventaire**, pas le serveur : la liste des 17 modules, des files et des canaux. À ne pas confondre avec `plateforme/serveur.ts`. L'ordre est celui de `PLAN_SOCLE.md` §3 — `univers` en premier parce qu'il ne dépend de rien et que tout le monde le lit. |

### `plateforme/` — le transverse, écrit UNE fois

| Fichier | L. | Rôle et ce qu'il faut savoir |
|---|---|---|
| `index.ts` | 19 | Réexporte les onze briques. C'est par ici qu'un module importe. |
| `erreurs.ts` | 94 | `ErreurMetier` : un `code` **stable en majuscules**, un `message` **déjà traduit par le serveur**, une `action` possible. Plus `erreurs.*`, les erreurs transverses (401, 403, 404, 409, 429…). Un refus sans motif ni suite est considéré comme un défaut. |
| `auth.ts` | 570 | Sessions, jetons, gardes de route. **Le plus gros fichier de la plateforme** — voir §7. |
| `config.ts` | 142 | Lecture et validation de l'environnement. Les fonctions **reçoivent** l'environnement au lieu de le lire, ce qui les rend testables. Elles **lèvent** plutôt que de se rabattre sur un défaut. |
| `contexte.ts` | 68 | `AsyncLocalStorage` : corrélation, langue, `userId`, IP, économie de données, libellé d'appareil. Traverse les `await` sans être passé en paramètre. `contexte()` rend `undefined` hors requête — les appelants doivent gérer l'absence. |
| `db.ts` | 62 | Le client Prisma. **Deux rôles PostgreSQL distincts**, voir §6. Refuse de démarrer si `DATABASE_URL_APP` vaut `DATABASE_URL`. |
| `serveur.ts` | 236 | Assemble Fastify : helmet, CORS (liste blanche d'origines), les deux hooks, le gestionnaire d'erreurs unique, le 404. |
| `permissions.ts` | 123 | Garde **et** filtre de projection — les deux. Vérifier le droit d'accéder ne suffit pas : il faut aussi retirer les champs qu'un acteur n'a pas à voir. |
| `idempotence.ts` | 117 | `executerUneSeuleFois` — `Idempotency-Key`, empreinte du corps, réponse conservée **24 h**. ⚠ Elle **écrit la réponse en clair en base** : ne jamais l'utiliser sur une route qui rend un secret. Rend **409** sur deux requêtes concurrentes de même clé. |
| `debit.ts` | 100 | `Limiteur.verifier(cle, regle)`. Magasin **en mémoire** (Redis prévu plus tard, le contrat ne changera pas). Deux règles : `ecriture` 60/min, `lecture` 300/min. La clé est construite par l'appelant, convention `<domaine>:<valeur>`. |
| `pagination.ts` | 44 | Curseur opaque, **jamais de numéro de page** : un décalage saute ou répète des lignes sur un jeu qui bouge. |
| `audit.ts` | 68 | `journaliser()` vers `audit_log`, **en ajout seul**. La garantie n'est pas dans ce fichier : elle est dans un `REVOKE UPDATE, DELETE` posé par la migration. Ne lève jamais — un échec de journalisation ne doit pas faire échouer l'action métier. |

### `observabilite/index.ts` (287 l.)

Journaux corrélés **sans donnée personnelle**, catalogue d'événements d'usage,
compteurs, et **quatre alertes seulement** — une alerte qui sonne tous les jours
ne protège plus rien.

`nettoyer()` retire les secrets avant journalisation : correspondance par
**sous-chaîne insensible à la casse** sur `jeton`, `token`, `secret`,
`password`, `motdepasse`, `authorization`, `cookie` ; correspondance **exacte**
sur `code`, `codeotp`, `coderetrait`, `cin`, `nif`, `telephone`… La distinction
est délibérée : en sous-chaîne, `code` emporterait `codeErreur`.

Les noms d'événements suivent `<chose>.<action>` (`compte.cree`,
`session.rafraichie`), les actions d'audit suivent `<domaine>.<chose>.<action>`.

### `temps-reel/index.ts` (223 l.)

WebSocket, trois canaux. **La seule propriété qui compte : une reconnexion ne
perd rien** — le client annonce le dernier numéro de séquence reçu, le serveur
renvoie le delta. Les modules diffusent **par événement**, jamais par appel
direct : `contenu` n'a pas à savoir qu'un WebSocket existe.

### `jobs/` (126 + 82 l.)

BullMQ sur Redis, six files. **Un travail rejoué ne produit pas deux fois son
effet** : BullMQ garantit une livraison *au moins une fois*, jamais *exactement
une fois*. `reference.ts` n'a aucune utilité métier — il montre la convention,
à copier pour écrire un vrai travailleur.

⚠ **Il n'existe ni cron ni file récurrente.** `idempotence.purger()` n'a aucun
appelant ; les clés expirées s'accumulent.

### `genere/prisma/`

Client Prisma généré, **gitignoré**. Régénérer avec `pnpm exec prisma generate`
après toute modification de `schema.prisma`, sinon le typage ignore les
nouvelles colonnes et les erreurs sont incompréhensibles.

---

## 6. La base de données

**Deux rôles PostgreSQL, et c'est structurel :**

| Variable | Rôle | Usage |
|---|---|---|
| `DATABASE_URL` | propriétaire | migrations et administration **uniquement** |
| `DATABASE_URL_APP` | `jp_app`, restreint | l'application, en permanence |

**Les garanties ne sont pas dans le code, elles sont dans les droits.** Le
journal d'audit, le grand livre financier et les jetons d'accès portent des
`REVOKE` : le code se contourne, un droit retiré non.

⚠ **Le piège à connaître.** La migration `socle` pose
`ALTER DEFAULT PRIVILEGES … GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO jp_app`,
qui accorde tout sur **toute table future**. Une table qui ne doit pas bouger
**doit porter son propre `REVOKE` dans sa propre migration**. Le piège a déjà
mordu deux fois.

**Les migrations sont écrites à la main**, jamais générées : cartouche de
commentaires en boîte, encadrées `BEGIN; … COMMIT;`, colonnes en `snake_case`
entre guillemets. Conventions de nommage : `<table>_pkey`, `<table>_<col>_key`,
`<table>_<col1>_<col2>_idx`, `<table>_<col>_fkey`. Motif **expansion /
contraction** : on ajoute et on renomme d'abord, on supprime dans une migration
ultérieure — une colonne retirée trop tôt fait tomber le code en place.

⚠ `prisma/migrations/` est dans `.prettierignore` : tout l'alignement est manuel.

⚠ Les **noms d'index** de plusieurs tables sont restés français alors que les
colonnes ont été anglicisées (`session_famille_idx`). Sans effet aujourd'hui,
aucun script ne comparant le schéma aux migrations.

---

## 7. `modules/` — la convention, et le seul module réel

### Les six fichiers, toujours les mêmes

| Fichier | Rôle | Interdits |
|---|---|---|
| `index.ts` | **La façade.** Les autres modules importent d'ici, jamais un fichier interne. | — |
| `routes.ts` | Déclaration, validation Zod, codes HTTP, débit, idempotence. | **Aucune logique métier** |
| `service.ts` | La logique, les transactions, les invariants. Seul point d'entrée du module. | — |
| `repository.ts` | Les seules requêtes SQL du domaine. **Interne**, ESLint le protège. | importé par un autre module |
| `events.ts` | Ce que le module publie et ce qu'il écoute. **Lit** le catalogue, ne redéclare aucune chaîne. | littéraux dupliqués |
| `erreurs.ts` | Codes d'erreur stables du domaine. | message générique |

### Les 17 domaines

| Module | Rôle | Dépend de | État |
|---|---|---|---|
| **`identite`** | comptes, sessions, vérification | aucun | **réel** |
| **`univers`** | JP Mode / Beauté / Tech — **les règles qui varient** : commission, livraison, fiche, litige | aucun | partiel |
| `catalogue` | articles, variantes, vitrines | stock | squelette |
| `stock` | quantités, réservations | **aucun, délibérément** | squelette |
| `commande` | panier, commande, lignes — **le carrefour** où argent et stock se rencontrent | stock, promotion, paiement, sequestre | squelette |
| `paiement` | mobile money, carte, reprise | sequestre | squelette |
| `sequestre` | retenue, libération, portefeuille — **la promesse du produit** | aucun | squelette |
| `livraison` | colis, statuts partagés, codes de retrait | aucun | squelette |
| `contenu` | clips, stories, looks | catalogue | squelette |
| `createur` | affiliation, précommandes | contenu, commande | squelette |
| `fidelite` | rang client, paliers — **par boutique, jamais global** | aucun | squelette |
| `promotion` | promotions, codes, éligibilité | fidelite, evenement | squelette |
| `evenement` | événements thématiques | aucun | squelette |
| `litige` | signalement, arbitrage, avis | sequestre | squelette |
| `moderation` | signalements, sanctions, recours | aucun | squelette |
| `notification` | push, courriel, SMS — **porte seul les plafonds** | aucun | squelette |
| `exploitation` | paramètres, audit, mesures | aucun | squelette |

Quelques invariants métier portés par la **base**, pas par le code : un litige
résolu sans décision motivée est rejeté par PostgreSQL ; `disponible =
quantite − reservee` est sous `SELECT … FOR UPDATE` avec deux `CHECK` ; le grand
livre financier est en ajout seul.

### `modules/identite/` — le seul à lire pour comprendre le style

Routes **implémentées** (toutes préfixées `/identite/`) :

| Route | Rôle |
|---|---|
| `POST /identite/otp/emettre` | envoi d'un code à 6 chiffres — réponse **identique** que le compte existe ou non |
| `POST /identite/otp/verifier` | vérification, création de compte, ouverture de session |
| `POST /identite/connexion` | connexion par mot de passe |
| `PATCH /identite/profil` | mise à jour du profil connecté |
| `POST /identite/rafraichir` | rotation du jeton de rafraîchissement |
| `POST /identite/reverifier` | preuve d'identité — ouvre 10 min de confiance |
| `GET /identite/sessions` | les appareils connectés |
| `DELETE /identite/sessions/:id` | couper un appareil |
| `DELETE /identite/sessions` | couper tous les autres |

---

## 8. Le mécanisme de session — à comprendre avant d'y toucher

Deux secrets, deux durées, deux tables :

- **jeton d'accès** — présenté à chaque requête, **15 min**, table
  `access_token`, opaque et **vérifié en base** (pas de JWT) ;
- **jeton de rafraîchissement** — format `v1.<génération>.<secret>`,
  **90 jours glissants**, plafond absolu **180 jours**, colonne
  `session.refresh_secret_hash`, ne circule que vers une seule route.

**Une session est un appareil** — une ligne, qui survit à toutes les rotations.
Cinq sessions vivantes au maximum ; la sixième évince la moins récemment
utilisée.

**Le secret est stable, seule la génération tourne.** C'est le point le plus
contre-intuitif du système. Si le secret tournait, un secret de génération N−3
serait indiscernable d'un secret inventé — les deux ne correspondant à rien en
base — donc on ne pourrait rien conclure, et révoquer sur cette base rouvrirait
un déni de service déclenchable avec n'importe quelle chaîne au hasard.

**La rotation est un compare-and-swap**, jamais un `SELECT … FOR UPDATE` : un
`UPDATE … WHERE generation = <présentée> AND revoked_at IS NULL AND …`. Une
ligne touchée, la course est gagnée ; zéro ligne, on relit et on arbitre
**quatre** issues — révoquée/expirée, génération supérieure (révocation, sinon
le compteur devient devinable par dichotomie), génération inférieure dans la
grâce de 60 s (on rend la courante sans incrémenter), génération inférieure hors
grâce (réutilisation : on révoque **cette session seule**).

**`access_token` n'a pas de colonne `revoked_at`** : sa validité se lit par
jointure sur la session. Révoquer une session invalide tous ses jetons d'accès
**sans écriture et sans délai** — c'est ce qui rend la révocation immédiate.

**Règles invariantes, à ne jamais enfreindre :**

1. Aucune décision de révocation avant que le secret soit **authentifié**.
2. Le hook global n'écrit **jamais** en base.
3. Aucun secret ne passe par `executerUneSeuleFois`.
4. Une réutilisation révoque **une session**, jamais le compte.
5. La fenêtre de confiance est portée par la **session**, jamais par le compte,
   et n'est **jamais** prolongée par une rotation.

Spécifications complètes : `docs/specs/F0.2-session-technique.md` et
`docs/specs/F0.2-session-fonctionnel.md`.

---

## 9. `packages/` — les cinq paquets partagés

### `@jp/contracts` — la source unique du contrat API

Schémas Zod. **Ni le serveur ni les clients ne redéclarent un type de requête ou
de réponse.** Un changement ici doit casser le typage des clients : c'est la
preuve que le contrat est réellement partagé.

| Fichier | L. | Rôle |
|---|---|---|
| `common.ts` | 147 | `HEADERS` (5 en-têtes), langues, pagination par curseur, enveloppe d'erreur |
| `auth.ts` | 457 | **Tout le domaine identité** : OTP, session, profil, et les cinq routes F0.2 |
| `universes.ts` | 252 | les trois univers et leurs règles |
| `exploitation.ts` | 188 | paramètres et mesures |
| 15 autres | 9 chacun | **talons vides**, un par domaine — à remplir |

⚠ **`auth` EST le contrat du domaine `identite`** — inscription, code à usage
unique, session, rotation, profil, appareils. Le nom ne correspond pas au
domaine : dette assumée, le namespace étant utilisé dans vingt-cinq fichiers des
trois applications. Ne pas chercher un `identity.ts` : il a existé, vide, et a
été supprimé — un fichier qui s'annonce « Contrat — identite » sans rien contenir
envoie chercher au mauvais endroit.

### `@jp/i18n` — les catalogues de messages

| Fichier | L. | Rôle |
|---|---|---|
| `messages.ts` | 180 | **EN, FR et MG côte à côte dans un seul objet.** `type Messages = Record<keyof typeof EN, string>` : **une clé manquante dans une langue casse la compilation.** C'est voulu. |
| `languages.ts` | 69 | les trois langues, source de `languageSchema` |
| `format.ts` | 99 | dates, heures, nombres, durées |
| `plural.ts` | 35 | le pluriel |

Convention de clé : `domaine.chose_precise`. **Jamais de message générique.**
Le malgache est environ 30 % plus long que le français — c'est là que les
maquettes tronquent en premier.

### `@jp/identite` — le parcours d'authentification, sans écran

Partagé entre mobile et web : la logique du parcours, aucun rendu.

| Fichier | L. | Rôle |
|---|---|---|
| `flow.ts` | 200 | la machine à états du parcours |
| `hook.ts` | 215 | le hook React qui la pilote |
| `api.ts` | 129 | le client HTTP d'identité |
| `labels.ts` | 117 | les libellés d'écran — **MG et FR seulement** |
| `request-cache.ts` | 114 | cache court des demandes OTP |
| `otp-boxes.ts` | 80 | les six cases du code, sans le DOM |

**La frontière entre `labels.ts` et `@jp/i18n`** : les **messages d'erreur**
sont rendus par le serveur, déjà traduits, en EN/FR/MG ; les **libellés
d'écran** sont les mots de la maquette, en MG/FR — les traduire en anglais
inventerait une langue que personne ne lira.

### `@jp/money` (299 l.)

**L'Ariary en entiers.** Aucun flottant nulle part : ESLint refuse un littéral
flottant hors de ce paquet.

### `@jp/ui` (562 l.)

Jetons de design, sept primitives, **les quatre états imposés** (chargement,
vide, erreur, hors ligne), l'univers dans l'interface. ⚠ **Aucun composant
React** — seulement des descriptions ; les composants réels vivent dans les
applications.

---

## 10. Les tests

`apps/api/test/` — **Testcontainers**, un vrai PostgreSQL 18, et **les
migrations réelles sont appliquées** (`prisma migrate deploy`). Les `REVOKE` et
les `CHECK` écrits à la main sont donc éprouvés pour de bon.

`demarrerBase()` rend trois accès : `prisma` (client en rôle restreint `jp_app`),
`appli` (pg brut en `jp_app`, pour éprouver les refus), `proprietaire` (pg brut
en superuser, pour la **contre-épreuve** — prouver que c'est le rôle qui refuse,
pas une faute de frappe).

**Il n'y a aucun nettoyage entre les tests** : un conteneur par **fichier**,
isolation par unicité des données (email neuf, UUID). Un test qui compte des
lignes doit partir d'un identifiant neuf.

**« La base est l'horloge »** : pour éprouver une expiration, on vieillit la
ligne en base plutôt que de simuler `Date`. Aucune bibliothèque de simulation
d'horloge n'est utilisée.

Les routes sont testées par `app.inject` sur un vrai serveur Fastify — mêmes
hooks, même gestionnaire d'erreurs qu'en production. ⚠ `app.inject`
court-circuite la pile HTTP : **CORS ne s'y applique jamais.**

⚠ Sans Docker, les fichiers qui montent un conteneur **échouent**, ils ne sont
pas sautés.

---

## 11. Commandes

```bash
pnpm verifier            # typage · style · tests · architecture · contrat
pnpm db:reset            # détruit le volume, rejoue toutes les migrations, seed
pnpm db:migrer           # prisma migrate dev
pnpm exec prisma generate  # APRÈS toute modification de schema.prisma
pnpm format              # prettier --write .
pnpm archi               # les 4 règles de dépendance, dans les deux sens
pnpm contrat             # les types du contrat API
```

---

## 12. Les pièges, en une liste

1. **Régénérer le client Prisma** après toute modification du schéma, sinon les
   erreurs de typage sont incompréhensibles.
2. **Une nouvelle table qui ne doit pas bouger porte son propre `REVOKE`.**
3. **Ne jamais passer un secret par `executerUneSeuleFois`** — elle stocke la
   réponse en clair 24 h.
4. **Le hook `onRequest` n'écrit jamais en base.**
5. **`contexte()` rend `undefined` dans `onRequest`** — `AsyncLocalStorage`
   n'est ouvert qu'au `preHandler`.
6. **Une clé i18n manquante dans une langue casse la compilation** — les trois
   catalogues doivent bouger ensemble.
7. **La plateforme ne peut pas importer un module** — ESLint fait échouer la CI.
8. **Les corps de fonction PL/pgSQL ne suivent pas un `RENAME COLUMN`** : il
   faut les recréer à la main.
9. **Un module « vide » a déjà ses six fichiers** — on les remplit, on n'en crée
   pas.
10. **Écrire le *pourquoi* en commentaire**, pas le *quoi*. C'est la convention
    la plus visible du dépôt et la première chose qu'une revue vérifie.
