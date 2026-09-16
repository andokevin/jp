# Learning Map

> **Fichier généré.** `pnpm avancement` le réécrit depuis l'état réel des
> issues GitHub. Ne le modifiez pas à la main — un tableau d'avancement tenu
> à la main ment au bout de trois jours.
>
> Dernière génération : 2026-09-06

## Projet en cours

**JP** — marketplace mode pour Madagascar. Commerce en direct, vente hors
direct, couche sociale. La promesse : **vous savez à qui vous payez** —
boutique vérifiée, transaction historisée, traçabilité *(DP-07, D-21)*.

## Objectif

Terminer la **vague 0 — le socle** (`S1` → `S10`), qui ne livre aucune
fonctionnalité visible mais que les 257 fonctionnalités supposent en place.
Ensuite seulement, la **tranche 1** : la première vente réelle.

## Le socle

| | Élément | | État | Issues |
|---|---|---|---|---|
| `S1` | Monorepo, TypeScript strict, intégration continue | `●●●●` | **fait** | #1280–#1283 |
| `S2` | Paquets fondamentaux — money, i18n, contracts | `●●●●` | **fait** | #1284–#1287 |
| `S3` | Plateforme API — le transverse écrit une fois | `●●●●●●●` | **fait** | #1288–#1294 |
| `S4` | Base de données — Prisma, migrations, Testcontainers | `●●●●●` | **fait** | #1295–#1299 |
| `S5` | Travail asynchrone — BullMQ, files, reprise | `●●●●` | **fait** | #1300–#1303 |
| `S6` | Temps réel — WebSocket, canaux, resynchronisation | `●●●●` | **fait** | #1304–#1307 |
| `S7` | Design system — jetons, primitives, les quatre états | `●●●●●` | **fait** | #1308–#1312 |
| `S8` | Coquille Expo — navigation, session, hors ligne | `●●●●○` | 4/5 | #1313–#1317 |
| `S9` | Coquilles Vite — tableau de bord interne et pages publiques | `●●●` | **fait** | #1318–#1320 |
| `S10` | Observabilité — journaux, métriques, alertes | `●●●●` | **fait** | #1321–#1324 |

**44 / 45** issues de socle fermées.

## La suite

| | |
|---|---|
| Tranche 1 — première vente réelle | 0 / 230 |
| *dont annulées par la refonte produit* | 72 |
| Prochaine issue | **#1317** — S8.5 Mesure du poids de l'APK et de la mémoire en intégration continue |

## Ce que le dépôt contient

| | |
|---|---|
| Fichiers TypeScript écrits | 204 |
| Tests | 308 |
| Migrations appliquées | 20 |

## Notions pratiquées

- **Union littérale et `as const`** — une liste écrite une fois, le type en découle
- **Prédicat de type** (`valeur is Langue`) — informer le compilateur, pas seulement répondre
- **`noUncheckedIndexedAccess`** — pourquoi `tableau[0]` peut être `undefined`
- **Droits PostgreSQL** — `REVOKE` ne vaut que si l'application n'est pas propriétaire
- **`ALTER TYPE … RENAME VALUE`** — renommer sans réécrire les lignes
- **`ON DELETE RESTRICT` contre `SET NULL`** — un `SET NULL` sur un journal en
  ajout seul serait une porte dérobée
- **Migration corrective** — une migration appliquée ne se réécrit jamais
- **Dépendances fantômes** — pnpm exige qu'on déclare ce qu'on importe
- **Pagination par curseur** — un décalage saute des lignes sur un jeu qui bouge
- **Tests dans les deux sens** — sans les cas qui doivent passer, une règle trop
  large paraît correcte
- **Compare-and-swap** — `UPDATE … WHERE compteur = <valeur lue>` remplace un
  verrou de ligne : une ligne touchée, j'ai gagné la course ; zéro, je relis et
  je décide. C'est la base qui arbitre, pas l'application *(F0.2)*
- **Un secret stable, un compteur qui tourne** — faire tourner le secret rendrait
  un vieux jeton indiscernable d'un jeton inventé. L'empreinte authentifie, le
  compteur se compare **après** *(F0.2, décision D2)*
- **Une validité par jointure** — `access_token` n'a pas de `revoked_at` :
  révoquer la session invalide tous ses jetons sans une seule écriture *(F0.2)*
- **Un hook global ne doit jamais écrire** — `verifierJeton` révoquait sur
  présentation d'un secret quelconque, sans authentification : un amplificateur
  déclenchable par n'importe qui *(F0.2, défaut D-A)*
- **Filtrer par sous-chaîne, pas par nom entier** — un nettoyeur de journaux qui
  compare `token` laisse passer `refreshToken` *(F0.2, défaut D-B)*

## Points de vigilance connus

- **`ALTER DEFAULT PRIVILEGES`** accorde `UPDATE`/`DELETE` aux tables futures.
  Le piège a mordu deux fois : `ecriture_financiere` *(migration n° 12)*, puis
  `access_token` *(F0.2)*. Toute table nouvelle qui ne doit pas bouger porte son
  propre `REVOKE`, dans sa propre migration.
- **Les noms d'index de `session` sont restés français** — l'anglicisation a
  renommé les colonnes et pas les index : `session_famille_idx` et
  `session_utilisateur_id_expire_le_idx` subsistent. Sans effet aujourd'hui,
  aucun script ne comparant le schéma aux migrations ; à reprendre le jour d'un
  `prisma migrate diff`. La dérive est probablement générale aux quatorze
  migrations d'anglicisation.
- **`family` survit à M1 et doit partir en M2** — avec une ligne par appareil,
  elle vaut toujours `id`. Elle n'a été gardée que pour ne pas faire tomber une
  API en place pendant la migration.
- ~~**L'intégration continue n'a jamais tourné** sur GitHub.~~ Levé le
  06/09/2026 : les six vérifications sont passées au vert sur la première pull
  request *(#1479)*. Trois y ont échoué d'abord — format, couverture
  backlog ↔ plan, audit de sécurité — dont deux qui étaient déjà rouges sur
  `master` sans que personne puisse le savoir.
- **Deux décisions produit ouvertes**, semées avec une valeur provisoire :
  `taux_commission_defaut = 80` *(8 %)* et
  `duree_reservation_catalogue_s = 1800` *(30 min)*.
- **Le réseau de développement est lent** — environ 18 s par requête au registre
  npm. Les installations lourdes (`S7`, `S8`) doivent être lancées en tâche de
  fond très en amont.

## Commandes

```bash
pnpm verifier      # typage · style · tests · architecture · contrat
pnpm db:reset      # reconstruit la base en ~22 s
pnpm avancement    # régénère ce fichier
pnpm couverture    # le plan couvre-t-il encore le backlog ?
```
