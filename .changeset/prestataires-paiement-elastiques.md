---
---

# `DP-21` — Le prestataire de paiement est un choix réversible

Aucun code. Deux fonctionnalités neuves, trois règles, et un chemin qui était
redouté au lieu d'être écrit.

## Le défaut corrigé

`DP-16` disait « l'architecture doit supporter les deux » sans dire **qui répond
à la question**. `F4.14` écrivait « mode atomique **si disponible** ». Tant que
« disponible » n'est pas une donnée, le code le devine — en production, sur un
paiement réel.

## Ce qui est ajouté

| | |
|---|---|
| `F4.15` **capacités et routage** 🆕 | chaque adaptateur déclare `operateurs`, `eclatement`, `beneficiairesTiers`, `versement`, `interrogation`, `rappel`, `devises`. **Une capacité non déclarée est absente.** Le routage `(moyen, opérateur) → préféré + replis` est un paramètre en double validation *(`F11.6`)*, pas un déploiement. |
| `F4.16` **versement différé** 🆕 | le chemin custodial — collecte, dette portée, versements sortants — **écrit et dormant**, derrière trois verrous : un prestataire déclarant `versement` **et** `interrogation`, un paramètre Admin en double validation, et une décision produit datée rouvrant `A-03`. |

**Trois familles de prestataires, et le produit tient avec n'importe laquelle** :
API opérateur directe *(MVola, Orange Money)*, agrégateur *(GoalPay
`goalpay.pro`, Papi `papi.mg`)*, carte. On peut en changer, en cumuler, ou router
MVola chez l'un et Orange chez l'autre.

## Les conséquences dures

- `eclatement: 'aucun'` **et** `beneficiairesTiers: false` → la boutique ne peut
  pas être créditée directement : **mode abonnement seul** *(`DP-15`)*, ou
  versement.
- `interrogation: false` → **aucun rejeu** *(`R-M7`)*, donc le prestataire ne
  sert que sur la patte pivot. Vérifié **au démarrage**, pas au premier rejeu.
- `rappel: 'aucun'` → le délai d'attente affiché est lu depuis la capacité.

## Règles neuves

`R-M11` aucune capacité n'est supposée · `R-M12` une somme collectée non versée
est une dette portée, datée, alertable — elle se solde, elle ne s'efface pas ·
`R-M13` en mode versement, la commande passe `PAYEE` à la collecte, jamais aux
versements sortants.

## Modèle de données

`payment.provider` **figé à l'initiation** — un rappel arrivé trois jours plus
tard, après un changement de routage, doit être traité par l'adaptateur qui a
émis la référence. `payment.nature` *(`collecte` | `versement`)*.
`ledger_account` gagne `jp_collecte`. Table `debt`, en ajout seul sauf
`settled_at`, avec son propre `REVOKE DELETE` — le piège
`ALTER DEFAULT PRIVILEGES` a déjà mordu deux fois.

**CDC §3.3 cesse de se contredire** : la section s'intitulait « plus de
séquestre » et décrivait encore `sequestre`, `portefeuille` et `retrait`. Le
premier est barré ; les deux autres deviennent ce qu'ils sont — les tables du
chemin dormant, marquées comme telles.

## Ce que `PO-11` devient

Non bloquant. La question reste à poser **par écrit** à MVola, Orange Money,
Airtel, GoalPay et Papi — le questionnaire à six points est au CDC §9, décision
n° 3 — mais les trois réponses possibles ont chacune leur chemin, et la réponse
se reporte **dans l'adaptateur**, pas dans un document.

## Effets sur le dépôt

264 → 266 fonctionnalités, `pnpm couverture` vert, 1 313 issues générées,
`pnpm verifier` 27/27. Aucune migration écrite — `F4.15` et `F4.16` portent les
leurs, à appliquer au moment de leur réalisation.
