# EP04 — Paiement

> 10 fonctionnalités · vague 1 · module `paiement`.
> Socle : [PLAN_SOCLE.md](PLAN_SOCLE.md) · gabarit détaillé : [EP00-identite.md](EP00-identite.md).
> **Amont** : [`JP_DECISIONS_PRODUIT.md`](../docs/JP_DECISIONS_PRODUIT.md) — `DP-07`, `DP-15`, `DP-16`, `DP-21`.

**On fait comme tout le commerce en ligne : le client paie, le vendeur reçoit son argent, JP ne récupère que sa commission.** Un débit, une confirmation, **deux ou trois crédits éclatés** *(`DP-16`)*.

**Le séquestre est supprimé** *(`DP-07`)* et **JP ne détient aucun fonds, à aucun moment** *(`R-M9`)* : les crédits vont directement sur les comptes des bénéficiaires. Ce qui est enregistré chez JP, c'est **la transaction**, jamais l'argent — et c'est ça, la traçabilité *(`D-21`)*.

**Aucun prestataire n'est supposé** *(`DP-21`)*. API opérateur directe *(MVola, Orange Money)*, agrégateur *(GoalPay, Papi)* ou carte : chacun **déclare ce qu'il sait faire** — éclater, créditer un tiers, verser, répondre sur le sort d'une référence — et le service lit cette déclaration *(`F4.15`)*. Le chemin custodial, où JP collecte puis reverse, est **écrit et dormant** *(`F4.16`)* : on le paie une fois, à froid, plutôt qu'en urgence sur des paiements en cours.

**La boutique choisit son mode** *(`DP-15`)* : **abonnement mensuel** — pas de patte commission, un seul crédit vers elle — ou **commission** — JP est crédité directement de sa part. **C'est l'éclatement qui rend la commission gratuite à collecter** : JP ne la récupère pas, elle lui est créditée.

| ID | Fonctionnalité | Phase | Prio | Détail |
|---|---|---|---|---|
| F4.1 | Paiement mobile money ⚠️ | P1 | M | complet |
| F4.14 | **Éclatement du paiement** *(`DP-16`)* | P1 | M | complet |
| **F4.15** | 🆕 **Capacités de prestataire et routage** *(`DP-21`)* | P1 | M | complet |
| **F4.16** | 🆕 **Versement différé, chemin dormant** *(`DP-21`)* | P1 | S | complet |
| F4.9 | ♻️ **Relevé des commissions** *(`DP-15`)* | P1 | S | moyen |
| F4.10 | Reprise après échec de paiement | P1 | M | complet |
| F4.11 | Facture PDF horodatée | P1 | M | complet |
| F4.2 | Paiement par carte ⚠️ | P1 | S | moyen |
| F4.13 | Historique des mouvements | P1 | S | moyen |
| ~~F4.4~~ ~~F4.5~~ ~~F4.6~~ ~~F4.7~~ ~~F4.8~~ | ~~Séquestre, libérations, remboursement, portefeuille~~ ❌ *(`DP-07`)* | — | — | — |
| ~~F4.3~~ ~~F4.12~~ | ~~Paiement à la livraison, acompte~~ ❌ *(`DP-04`)* | — | — | — |

> ### L'exposition juridique reste supprimée
>
> `docs/marque/` désigne comme **« principal risque du projet »** le régime d'un
> tiers non agréé conservant des fonds d'acheteurs — **loi 2016-056, art. 79-80**,
> action `A-03`. **JP ne recevant aucun fonds, ce risque n'existe pas.**

---

## F4.14 — L'éclatement du paiement

`P1 · M · complet` — **Règles** R-M4 à R-M7, R-M9, R-M10 · **Recette** RB2, RB10, RB11 · **Décision** `DP-16` · **Bloque** `F10.1`, `F15.5`

### 1. Conception

```
paiement de l'acheteuse — UN débit, UNE confirmation
        │  éclatement par le prestataire
   ┌────┴──────────────┬──────────────┐
   ▼                   ▼              ▼
mobile money       compte JP      mobile money
de la boutique    (commission,    de la créatrice
   (le net)         si mode        (si affiliée)
                  commission)
```

- **R-M9** — **JP ne détient aucun fonds, à aucun moment.** Les crédits vont directement aux bénéficiaires.
- **R-M10** — **L'éclatement atomique est le cas nominal.** Le nombre de bénéficiaires ne change **rien** pour l'acheteuse : un débit, une confirmation.

**Le nombre de crédits, par situation** :

| Situation | Crédits |
|---|---|
| Boutique en **abonnement**, vente simple | **1** — la boutique |
| Boutique en **commission**, vente simple | **2** — la boutique, JP |
| Boutique en **commission**, vente affiliée | **3** — la boutique, JP, la créatrice |

### 2. Le repli, si le prestataire n'éclate pas *(`PO-11`)*

**On code le repli, on préfère le nominal.** L'architecture supporte les deux — c'est ce qui évite d'attendre la réponse des opérateurs pour commencer.

**Le choix entre les deux n'est pas une devinette** : il est lu dans `Capacites.eclatement` du prestataire routé *(`F4.15`)*. Une capacité non déclarée vaut `'aucun'` — et si ni l'éclatement ni le bénéficiaire tiers ne sont disponibles, le mode commission est refusé à l'activation, ou le chemin dormant `F4.16` prend le relais.

- **R-M4** — **la requête vers la boutique est la requête pivot.** Émise en premier ; **son échec annule tout** : ni commande, ni requête suivante. Rien n'a bougé.
- **R-M5** — **les requêtes secondaires sont rattrapables, jamais bloquantes.** Commission JP ou part créatrice : un échec **ne remet pas la commande en cause**, la somme due est enregistrée et rejouée.
- **R-M6** — **le nombre de confirmations est annoncé avant l'écran de paiement.** Un deuxième code non annoncé est indiscernable d'une fraude.
- **R-M7** — 🔒 **on ne rejoue jamais à l'aveugle** : on interroge d'abord l'opérateur sur le sort de sa référence, on ne rejoue que si la réponse est « non effectué ».

> **Il n'existe pas de « tout ou rien » entre plusieurs transferts mobile money.**
> `R-M4` et `R-M5` n'établissent pas l'atomicité : elles organisent l'échec
> partiel pour qu'il tombe **toujours du côté rattrapable**. **L'ordre est une
> règle de sécurité**, pas un détail — l'inverser produirait des commissions
> encaissées sur des commandes inexistantes.

> ### ⚠️ `PO-11` — la question la plus importante du projet
>
> *« Un encaissement unique peut-il être réparti automatiquement vers plusieurs
> comptes bénéficiaires, en une seule opération, avec un seul code de
> confirmation pour le payeur ? »*
>
> À poser à **MVola, Orange Money et Airtel**. Si la réponse est non **et**
> qu'aucun bénéficiaire tiers n'est possible, l'argent devra transiter par JP —
> **et le risque juridique reviendra avec lui**.

### 3. Structure de code

```
apps/api/src/modules/paiement/
├─ plan.ts             calcul des parts AVANT tout appel — net, commission, créatrice
├─ eclatement.ts       mode atomique si disponible, sinon requêtes ordonnées
├─ rejeu.ts            reprise des pattes secondaires — interroge AVANT (R-M7)
└─ *.test.ts
apps/mobile/src/features/paiement/composants/AnnonceConfirmations.tsx
```

### 4. Base de données

`paiement` porte `rang` *(`pivot` | `secondaire`)*, `beneficiaire_type` *(**`boutique` | `jp` | `createur`**)*, `beneficiaire_id`, `msisdn_destination` **figé**, `nb_rejeux`, `prochain_rejeu_le`.

`commande` porte **`taux_commission_pour_mille`** et **`mode_remuneration`**, **figés à la création** *(`R-G3`, `R-B5`)*.

```sql
CREATE INDEX paiement_par_commande ON paiement (commande_id, rang);
CREATE INDEX paiement_a_rejouer ON paiement (prochain_rejeu_le)
  WHERE rang = 'secondaire' AND statut = 'ECHOUE';
```

**La somme des crédits d'une commande égale le montant débité** — à vérifier par test, pas par `CHECK`.

### 5. Design

```
Screen — payment plan, shown BEFORE the operator prompt.
A compact card: "Vous allez recevoir 1 demande de confirmation" with a large
numeral and the total "50 000 Ar". Below, a muted breakdown visible only to the
SHOP in its own studio — never to the buyer: "Miora 47 500 Ar · JP 2 500 Ar".
The buyer sees ONLY her total and the verified-shop line.
Produce a second frame for the fallback mode: "2 demandes de confirmation",
with the info line "La deuxième arrive juste après la première."
```

**L'acheteuse ne voit jamais la répartition.** Elle paie un prix ; comment il se répartit ne la regarde pas, et le lui montrer ferait apparaître une commission qu'elle ne paie pas *(`R-B1`)*.

### 6. Backend

`GET /commandes/:id/plan-paiement` → `{ confirmations, total }` *(sans la répartition)* · `POST /commandes/:id/paiement` · job `rejeuPattesSecondaires`.

**Tests** : abonnement → **1 crédit** ; commission → **2** ; commission + affiliation → **3** ; **la somme des crédits égale le débit**, au centime ; **mode atomique** : tout ou rien ; **repli** : échec du pivot → aucune commande ; échec d'un secondaire → commande créée, patte rejouée **après interrogation** *(`R-M7`)* ; rejeu avec la même clé → pas de double crédit ; **l'acheteuse ne voit jamais la répartition**.

```issues
feature: F4.14
titre: Éclatement du paiement, atomique ou en requêtes ordonnées
epic: "04"
phase: P1
prio: M
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F3.7]
```

---

## F4.15 — Capacités de prestataire déclarées, et routage

`P1 · M · complet` — **Règles** R-M2, R-M4, R-M7, R-M11 · **Décision** `DP-21` · **Bloque** `F4.14`, `F4.16`

### 1. Conception

Le plan écrivait « mode atomique **si disponible**, sinon requêtes ordonnées » sans jamais dire **qui répond à « disponible »**. Tant que ce mot n'est pas une donnée, le code le devine — et il le devine au moment le plus cher, en production, sur un paiement réel.

**Un prestataire déclare ce qu'il sait faire. Le service lit cette déclaration. Il ne suppose jamais.**

**Trois familles de prestataires, et le produit doit tenir avec n'importe laquelle** :

| Famille | Exemples | Ce qu'on en attend, et ce qui manque souvent |
|---|---|---|
| **API opérateur directe** | MVola, Orange Money | couverture d'un seul opérateur · éclatement improbable · bénéficiaire tiers incertain · interrogation de statut à vérifier |
| **Agrégateur** | GoalPay *(goalpay.pro)*, Papi *(papi.mg)* | plusieurs opérateurs en un seul contrat · **versement** souvent disponible · éclatement rarement atomique · dépendance à un tiers de plus |
| **Carte** *(F4.2)* | agrégateur international | diaspora *(F16.4)* · devises étrangères · jamais de mobile money |

**Ce qui est déclaré** :

```ts
type Capacites = {
  operateurs: Operateur[];                            // mvola | orange | airtel | carte
  eclatement: 'atomique' | 'sequentiel' | 'aucun';
  beneficiairesTiers: boolean;   // créditer un compte qui n'est pas le nôtre
  versement: boolean;            // pousser vers un MSISDN arbitraire (F4.16)
  interrogation: boolean;        // connaître le sort d'une référence (R-M7)
  rappel: 'signe' | 'non_signe' | 'aucun';
  devises: string[];             // 'MGA', et EUR/USD pour la diaspora
};
```

> ### La valeur par défaut est toujours la plus dégradée
>
> Un champ absent vaut `eclatement: 'aucun'`, `beneficiairesTiers: false`,
> `versement: false`, `interrogation: false`. **Une capacité non déclarée est
> une capacité absente** — l'inverse ferait qu'un adaptateur mal rempli prenne
> le chemin nominal et casse sur un vrai paiement.

**Les conséquences dures, et elles ne se négocient pas** *(`R-M11`)* :

| Capacité manquante | Ce que le produit fait |
|---|---|
| `eclatement: 'aucun'` + `beneficiairesTiers: false` | l'éclatement est impossible : la boutique ne peut pas être créditée directement → seul le **mode abonnement** *(`DP-15`)* reste ouvert, ou le versement *(`F4.16`)* si un prestataire le porte |
| `interrogation: false` | **aucun rejeu n'est permis** *(`R-M7` — on ne rejoue jamais à l'aveugle)*. Le prestataire est donc **inutilisable pour une patte secondaire** : il ne sert qu'au pivot |
| `rappel: 'aucun'` | la confirmation ne peut venir que de la réinterrogation périodique : le délai d'attente affiché *(`F4.1`)* doit être allongé, et il est lu depuis la capacité, pas codé en dur |
| opérateur non couvert | le moyen de paiement **n'apparaît pas** à l'écran de choix. Il n'est jamais grisé sans explication |

**Le routage** — une table `(moyen, opérateur) → [préféré, replis…]`, **paramétrée par l'Admin** avec double validation *(`F11.6`, `DP-12`)*. Elle n'est pas dans le code : changer de prestataire un dimanche soir de panne ne doit pas demander un déploiement.

**Le prestataire est figé sur le paiement**, comme le taux de commission l'est sur la commande *(`R-G3`)*. Un rappel qui arrive trois jours plus tard, après un changement de routage, doit être traité par l'adaptateur qui a émis la référence — sinon la signature ne vérifie plus et le paiement reste orphelin.

**Cas d'échec**

| Cas | Comportement |
|---|---|
| Aucun prestataire ne couvre un opérateur | le moyen disparaît de l'écran ; si plus aucun ne reste, la commande n'est pas créée et le dit |
| Préféré indisponible | bascule sur le repli, **la capacité du repli est relue** — elle n'est pas supposée identique |
| Capacité déclarée mais fausse en production | l'échec tombe dans le chemin `F4.14` déjà prévu ; l'écart est journalisé et alerte *(`F11.7`)* |
| Rappel d'un prestataire retiré du routage | **traité quand même** — la route de rappel lit `paiement.prestataire`, pas la table de routage |

### 2. Structure de code

```
apps/api/src/modules/paiement/prestataires/
├─ Prestataire.ts            interface + type Capacites + valeurs par défaut dégradées
├─ registre.ts               enregistrement, lecture des capacités, choix par (moyen, opérateur)
├─ routage.ts                table paramétrée (F11.6), préféré + replis
├─ directs/
│  ├─ mvola.ts · orange.ts · airtel.ts
├─ agregateurs/
│  ├─ goalpay.ts · papi.ts
└─ carte.ts
```

`registre.ts` est la seule pièce que `service.ts`, `eclatement.ts` et `rejeu.ts` consultent. **Aucun de ces trois fichiers ne nomme jamais un prestataire** — c'est le test d'architecture qui le garantit *(voir §5)*.

### 3. Base de données

Migration `..._f4_15_prestataire_et_routage` :

```sql
ALTER TABLE payment ADD COLUMN provider text NOT NULL DEFAULT 'inconnu';
-- figé à l'initiation : c'est lui qui route le rappel et autorise le rejeu
CREATE INDEX payment_provider_idx ON payment (provider, status);
```

Le routage vit dans `setting` *(`F11.6`)*, pas dans une table dédiée : c'est un paramètre sensible, il doit passer par la double validation existante et laisser une trace dans `parametre_modification`.

**Les capacités ne sont pas en base.** Elles sont déclarées dans le code de l'adaptateur, avec lui, versionnées avec lui. Une capacité en base serait modifiable sans relire l'implémentation — c'est exactement la porte qui fait croire qu'un prestataire éclate alors qu'il ne le sait pas.

### 4. Design

**Prompt Stitch** — préambule commun, puis :

```
Screen 1 — buyer payment method list, capability-driven.
Same layout as F4.1 screen 1, but produce three frames showing what the buyer
sees as coverage changes: (a) all four rows present; (b) only "MVola" and "Carte
bancaire" present, with no greyed rows and no explanation — absent means absent;
(c) a single row plus a muted line "Un seul moyen de paiement est disponible
en ce moment."

Screen 2 — admin routing table (internal dashboard, not mobile).
A table with columns "Moyen", "Prestataire préféré", "Replis", "Capacités" and
one row per operator; the capabilities cell shows small chips like "éclatement
séquentiel", "versement", "interrogation", with missing ones rendered as muted
struck-through chips. A banner at the top reads "Toute modification demande la
confirmation du second compte Admin." Include a diff-confirmation modal showing
old value, new value, and the requesting account.
```

### 5. Backend

`GET /moyens-paiement` → la liste **calculée depuis les capacités**, jamais une constante · `PUT /admin/routage-paiement` *(double validation, `F11.6`)* · `GET /admin/prestataires` → capacités déclarées, pour la table.

**Tests** :
- adaptateur déclarant `{}` → toutes capacités dégradées, aucun chemin nominal pris ;
- `interrogation: false` → refus d'inscrire ce prestataire sur une patte secondaire, **au démarrage**, pas au premier rejeu ;
- `eclatement: 'aucun'` + `beneficiairesTiers: false` + aucun prestataire à versement → le mode commission est **refusé à l'activation** pour la boutique, avec le motif ;
- rappel reçu pour un prestataire retiré du routage → traité, signature vérifiée par l'adaptateur figé ;
- bascule sur un repli → les capacités du repli sont relues ;
- **contrôle d'architecture** : `service.ts`, `eclatement.ts` et `rejeu.ts` n'importent aucun fichier de `prestataires/directs/` ni de `prestataires/agregateurs/`. À ajouter à `scripts/check-architecture.mjs`.

### 6. Frontend

L'écran de choix d'opérateur *(`F4.1`)* lit `GET /moyens-paiement`. **Il ne contient aucune liste en dur** — c'est ce qui permet d'ouvrir Airtel ou de fermer Orange sans livrer une version.

**Tests** : un seul moyen → pas de sélecteur, bouton direct ; aucun moyen → écran d'indisponibilité avec le numéro de la boutique, pas une page blanche.

```issues
feature: F4.15
titre: Capacités de prestataire déclarées et routage paramétré
epic: "04"
phase: P1
prio: M
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F4.1]
```

---

## F4.16 — Versement différé, le chemin dormant

`P1 · S · complet` — **Règles** R-M9, R-M12, R-M13 · **Décision** `DP-21` · **Dépend de** F4.15

### 1. Conception

`DP-16` pose trois réponses possibles à `PO-11` et n'en conçoit que deux. La troisième — **aucun prestataire ne sait créditer un bénéficiaire tiers** — y est traitée comme une catastrophe : *« l'argent passe par JP, et le risque juridique avec »*.

C'est vrai, et ce n'est pas une raison pour ne pas l'écrire. **Un chemin non conçu est un chemin qu'on découvre sous contrainte**, le jour où le seul prestataire disponible ne fait que de la collecte.

**Le chemin** :

```
1. collecte      acheteuse → compte JP chez le prestataire     (nature = collecte, pivot)
2. dette         JP doit N montants à N bénéficiaires          (le journal la porte)
3. versements    compte JP → mobile money boutique, créatrice  (nature = versement, secondaires)
```

**Ce que ça change, et c'est tout ce qui compte** :

| | Éclatement *(nominal)* | Versement *(dormant)* |
|---|---|---|
| JP détient des fonds | jamais *(`R-M9`)* | **oui, entre 1 et 3** |
| Le pivot | la patte boutique — son échec annule tout *(`R-M4`)* | **la collecte** |
| Un secondaire qui échoue | une somme non versée, mais **jamais détenue** | **une dette de JP**, avec un âge et un porteur |
| Régime juridique | `A-03` sans objet | **`A-03` rouvert** — loi 2016-056, art. 79-80 |
| Le journal | trace un mouvement arrivé ailleurs | **porte un solde** |

> ### Pourquoi c'est dormant et pas supprimé
>
> Le coût de l'écrire aujourd'hui est une colonne, un compte de journal et un
> interrupteur. Le coût de l'écrire en urgence est une migration sur des
> paiements en cours. **On paie le premier.**
>
> Et l'inverse est vrai aussi : **le laisser activable par inadvertance serait
> pire que ne pas l'écrire.** D'où les trois verrous ci-dessous.

**Les trois verrous d'activation** — les trois, pas deux :

1. un prestataire déclare `versement: true` **et** `interrogation: true` *(sans interrogation, un versement échoué n'est pas rejouable, et la dette ne se solde jamais)* ;
2. un paramètre Admin `paiement.mode = 'eclatement' | 'versement'`, en **double validation** *(`F11.6`, `DP-12`)*, tracé dans `parametre_modification` ;
3. une **décision produit datée** qui rouvre `A-03` en connaissance de cause. Sans elle, le paramètre refuse la valeur `versement`.

**R-M12** — **toute somme collectée et non versée est une dette portée, datée et alertable.** Un versement qui échoue produit une ligne de dette dont l'âge est un indicateur d'exploitation *(`F11.7`)*, pas une entrée de journal muette.

**R-M13** — **en mode versement, la commande passe `PAYEE` à la collecte confirmée**, pas aux versements. Attendre les versements ferait dépendre l'expédition d'un virement sortant, et la boutique n'y peut rien.

**Cas d'échec**

| Cas | Comportement |
|---|---|
| Collecte échouée | ni commande, ni dette — rigoureusement le comportement du pivot `R-M4` |
| Versement boutique échoué | commande `PAYEE`, dette ouverte, rejeu après interrogation *(`R-M7`)*, alerte au-delà du seuil d'âge |
| Versement rejoué deux fois | clé d'idempotence par `(commandeId, beneficiaire)` — **pas par tentative** |
| Retour en mode éclatement | les dettes ouvertes se soldent dans l'ancien mode ; **on ne migre jamais une dette en cours** |

### 2. Structure de code

```
apps/api/src/modules/paiement/
├─ versement.ts        ouverture de dette, émission, solde
├─ dette.ts            lecture, âge, alerte
└─ eclatement.ts       ← choisit entre les deux modes, déjà en place (F4.14)
apps/api/src/jobs/rejeuVersements.ts
apps/admin/src/features/paiement/EcranDettes.tsx
```

`versement.ts` réutilise `rejeu.ts` : l'interrogation avant rejeu *(`R-M7`)* est la même règle, elle n'est pas réécrite.

### 3. Base de données

Migration `..._f4_16_versement_dormant` :

```sql
ALTER TYPE payment_nature  AS ENUM ('collecte', 'versement');   -- nouveau type
ALTER TABLE payment ADD COLUMN nature payment_nature NOT NULL DEFAULT 'collecte';
ALTER TYPE ledger_account ADD VALUE 'jp_collecte';

CREATE TABLE debt (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES sales_order(id) ON DELETE RESTRICT,
  beneficiary_type beneficiary_type NOT NULL,
  beneficiary_id uuid,
  amount integer NOT NULL CHECK (amount > 0),
  settled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX debt_ouvertes ON debt (created_at) WHERE settled_at IS NULL;
```

**`ALTER TYPE … ADD VALUE` n'est pas transactionnel** sous PostgreSQL : la migration l'isole dans sa propre étape, avant toute utilisation de la valeur. Le piège est déjà connu du dépôt *(`ALTER TYPE … RENAME VALUE`, migration n° 12)*.

`debt` est en **ajout seul sauf `settled_at`** : `REVOKE DELETE` dans la migration, comme `ledger_entry`. Une dette qui disparaît est une dette qu'on ne doit plus — ça ne s'efface pas, ça se solde.

⚠️ **`ALTER DEFAULT PRIVILEGES` accorde `UPDATE`/`DELETE` aux tables futures.** Le piège a déjà mordu deux fois. `debt` porte son propre `REVOKE DELETE`, dans sa propre migration.

### 4. Design

**Prompt Stitch** — préambule commun, puis :

```
Screen — internal dashboard, "Sommes collectées non versées".
A prominent summary card with the total held and a count, in a warning tone when
any row exceeds the age threshold: "3 200 000 Ar dus · 14 versements en attente".
Below, a table with columns "Commande", "Bénéficiaire", "Montant", "Âge",
"Dernière tentative", "Motif", each row carrying a "Rejouer" action; rows past
the threshold are tinted. A header banner states "Mode versement actif — JP
détient des fonds entre la collecte et le versement." Include the empty state:
"Aucune somme en attente" with a calm check icon.
```

Le bandeau n'est pas décoratif : **il rappelle à l'exploitant, chaque jour, le régime dans lequel le produit se trouve.**

### 5. Backend

`GET /admin/dettes?age=` · `POST /admin/dettes/:id/rejeu` *(interroge avant, `R-M7`)* · job `rejeuVersements` à intervalle croissant.

**Tests** :
- mode `eclatement` *(défaut)* → `versement.ts` n'est jamais appelé, aucune ligne `debt`, aucun compte `jp_collecte` mouvementé ;
- paramètre passé à `versement` **sans** prestataire déclarant `versement: true` → refusé, avec le motif ;
- paramètre passé à `versement` **sans** décision produit enregistrée → refusé ;
- collecte confirmée → commande `PAYEE` *(`R-M13`)* et N dettes ouvertes ;
- versement confirmé → dette soldée, `settled_at` posé, écriture de journal ;
- rejeu avec la même clé → **un seul versement** ;
- `DELETE` sur `debt` → refusé par les droits, pas par l'application ;
- retour en mode `eclatement` avec des dettes ouvertes → elles restent rejouables.

### 6. Frontend

**Aucun écran acheteur, aucun écran boutique.** Le mode versement est invisible des deux côtés : l'acheteuse paie pareil, la boutique reçoit pareil — plus tard, et c'est le seul écart. Seul le tableau de bord interne le montre.

**Tests** : écran vide en mode nominal ; tri par âge décroissant par défaut.

```issues
feature: F4.16
titre: Versement différé, chemin dormant
epic: "04"
phase: P1
prio: S
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F4.15]
```

---

## F4.9 — Relevé des commissions ♻️

`P1 · S · moyen` — **Règles** R-G1, R-G3 · **Décision** `DP-15`

**Conception** — en mode commission, la boutique voit **avant la mise en vente et sur chaque commande** : *« Vente 50 000 Ar — commission 2 500 Ar — vous recevez 47 500 Ar »* *(`R-G1`)*. **Les 47 500 Ar arrivent directement sur son mobile money** : la commission n'est pas prélevée après, elle est **une patte de l'éclatement** *(`DP-16`)*. Le barème est **historisé** et **figé à la commande** *(`R-G3`)*.

**En mode abonnement**, cet écran affiche *« vous recevez 100 % »* et renvoie à l'abonnement *(`F10.3`)*.

**Base** — `bareme_commission`, `commande.taux_commission_pour_mille` et `mode_remuneration`, **figés à la création**.

**Backend** — `GET /boutique/commissions?periode=`, export tableur.

**Tests** : le taux affiché avant mise en vente est celui appliqué ; un changement de barème ne touche aucune commande existante ; en mode abonnement, aucune commission n'apparaît.

```issues
feature: F4.9
titre: Relevé des commissions prélevées
epic: "04"
phase: P1
prio: S
etapes: [conception, design, backend, frontend]
depend: [F4.14]
```

---

## F4.1 — Paiement mobile money

`P1 · M · complet` — **Règles** R-M1, R-M2 · **Recette** RB10 · **⚠️ décision J0 : prestataires** *(API opérateur directe, agrégateur — GoalPay, Papi —, ou les deux ; capacités en `F4.15`)*

### 1. Conception

**A** : « Payer » → opérateur présélectionné d'après son numéro → confirme le montant → **reçoit la demande de validation sur son téléphone** (USSD ou notification opérateur) → saisit son code → retour dans l'app → confirmation avec le numéro de commande.

**Le point critique de tout le produit** : pendant l'attente de confirmation opérateur (jusqu'à 60 s), afficher un écran d'attente **explicite** avec le minuteur de réservation **suspendu** *(R-S5)*. **Ne jamais laisser un écran figé** — c'est là que l'acheteuse croit avoir perdu son argent, et une seule occurrence de cette impression détruit la confiance qu'on met des mois à construire.

**Machine à états** *(CDC §4.2)* :
```
INITIE → EN_ATTENTE_OPERATEUR → CONFIRME
             │                      │
             ├─ ECHOUE              └─→ REMBOURSE (total ou partiel)
             └─ EXPIRE
```

**Idempotence obligatoire** *(R-M2, RB10)* : chaque tentative porte une clé unique. Un rejeu avec la même clé renvoie le résultat initial **sans nouveau prélèvement**. Clé conservée 24 h minimum.

**Rappels asynchrones** : signature vérifiée, traitement idempotent, et **réception possible avant même la réponse synchrone** — le webhook peut arriver avant que l'appel initial ne rende sa réponse. Le code doit gérer cet ordre.

**Réconciliation active** : tout paiement resté `EN_ATTENTE_OPERATEUR` au-delà d'un délai est **réinterrogé**, jamais abandonné silencieusement. Un paiement oublié dans cet état est de l'argent prélevé sans commande.

### 2. Structure de code

```
apps/api/src/modules/paiement/
├─ routes.ts             POST /commandes/:id/paiement · POST /webhooks/paiement/:p
├─ service.ts            initier() · traiterRappel() · reinterroger()
├─ machine.ts            transitions strictes
├─ prestataires/        ← interface, capacités et routage : F4.15
│  ├─ Prestataire.ts     initier, verifierSignature, interroger + `Capacites`
│  ├─ registre.ts · routage.ts
│  ├─ directs/{mvola,orange,airtel}.ts
│  ├─ agregateurs/{goalpay,papi}.ts
│  └─ carte.ts
├─ idempotence.ts        délègue à plateforme/idempotence.ts
├─ erreurs.ts            PAIEMENT_ECHOUE · PAIEMENT_EXPIRE · MONTANT_INCOHERENT
└─ *.test.ts
apps/api/src/jobs/reconciliationPaiements.ts     réinterrogation périodique
apps/mobile/src/features/paiement/
├─ ecrans/{EcranChoixOperateur,EcranAttenteOperateur,EcranConfirmation}.tsx
└─ hooks/usePaiement.ts
```

L'interface `Prestataire` est la seule dépendance publique : ajouter un opérateur ne touche pas le service. **Et `service.ts` ne nomme aucun prestataire** — un contrôle d'architecture le garantit *(`F4.15`)*.

### 3. Base de données

Migration `..._f4_1_paiement` — `paiement` (CDC §3.3) avec `cle_idempotence UQ`, `reference_externe`, `payeur_utilisateur_id`, `payeur_pays`.

```sql
CREATE UNIQUE INDEX paiement_idempotence ON paiement (cle_idempotence);
CREATE INDEX paiement_a_reinterroger ON paiement (cree_le)
  WHERE statut = 'en_attente_operateur';
ALTER TABLE paiement ADD CONSTRAINT montant_positif CHECK (montant > 0);
```

L'index partiel de réinterrogation est ce qui rend la réconciliation bon marché.

### 4. Design

**Prompt Stitch** — préambule commun de [PLAN_SOCLE §8](PLAN_SOCLE.md), puis :

```
Screen 1 — "Comment payer ?".
Vertical order: an amount header card showing "À payer" and "55 000 Ar" in very
large bold; three operator rows, each with the operator logo area, name
("MVola", "Orange Money", "Airtel Money"), the masked number "034 •• ••• 67"
under the first one, and a radio on the right; MVola is pre-selected with a small
"votre numéro" tag; a fourth row "Carte bancaire". Above the button, a muted
line: "Boutique vérifiée — identité et Mobile Money contrôlés." Pinned bottom:
full-width primary button "Payer 55 000 Ar".

Screen 2 — waiting for operator confirmation. THIS SCREEN MUST NEVER LOOK FROZEN.
Vertical order: a large animated phone illustration with radiating waves; title
"Validez sur votre téléphone"; a numbered three-step list, the current step
highlighted: "1. Une demande MVola s'affiche sur votre écran", "2. Saisissez
votre code secret", "3. Revenez ici"; a live elapsed indicator "Nous attendons la
confirmation… 12 s" with an animated dot row; a green reassurance card with a
pause icon reading "Votre réservation est mise en pause — vous ne perdrez pas
votre article"; a secondary text link at the bottom "Je n'ai rien reçu".

Screen 3 — "Je n'ai rien reçu" help sheet: three collapsible rows "Vérifiez que
votre téléphone a du réseau", "Composez #111# pour voir vos demandes en attente",
"Le montant n'a pas été prélevé si rien ne s'affiche", plus a primary button
"Réessayer le paiement" and a secondary "Choisir un autre moyen".

Screen 4 — payment confirmed: a large green check, "Paiement confirmé",
the order number "#1042", the honest payment card ("Boutique vérifiée par JP —
identité et Mobile Money contrôlés"), and a primary button "Suivre ma commande".
```

### 5. Backend

`POST /commandes/:id/paiement` `{ moyen, msisdn? }`, **`Idempotency-Key` requis** → 202 `{ paiementId, statut: 'en_attente_operateur' }`.
`POST /webhooks/paiement/:prestataire` — signature vérifiée, traitement idempotent, **tolérant à l'arrivée précoce**.
`GET /paiements/:id` — sondage côté client pendant l'attente.

À la confirmation : `paiement.confirme` → consommation de la réservation *(F1.10)*, passage de la commande en `PAYEE`, journalisation. **Les crédits sont déjà partis** — c'est l'éclatement qui les a émis *(`F4.14`, `R-M10`)*. Ancienne rédaction : création du séquestre *(F4.4)*, écritures financières, notification à la boutique avec **le montant net, commission affichée** *(F10.1)*.

**Tests — les plus exigeants du dépôt, avec ceux du stock :**
- Rejeu de la même clé d'idempotence → **même résultat, un seul prélèvement** *(RB10)*.
- Webhook reçu **deux fois** → un seul traitement.
- **Échec de l'encaissement → aucune commande créée.** Rien n'a bougé.
- **Échec d'une patte secondaire → la commande existe, l'expédition suit, la patte est rejouée après interrogation** *(`R-M5`, `R-M7`)*.
- Webhook reçu **avant** la réponse synchrone → traitement correct.
- Coupure provoquée **à chaque étape** du parcours → ni double prélèvement, ni commande perdue *(RB10)*.
- Paiement expiré → réservation libérée, commande annulée, aucune écriture financière orpheline.
- Montant du webhook différent du montant attendu → refus et alerte, **jamais d'ajustement silencieux**.
- Réinterrogation d'un paiement resté en attente 10 min → statut résolu.
- Minuteur de réservation **suspendu** pendant l'attente, repris à l'échec.

### 6. Frontend

`usePaiement` — sondage avec intervalle croissant, écran d'attente **animé** (jamais figé), temps écoulé affiché. Sortie de l'application pendant l'attente → reprise à l'ouverture sur le même écran, statut resynchronisé.

Le lien « Je n'ai rien reçu » est essentiel : il donne à l'acheteuse une action au moment précis où elle doute.

```issues
feature: F4.1
titre: Paiement MVola, Orange Money, Airtel Money
epic: "04"
phase: P1
prio: M
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F3.7]
```

---

## F4.10 — Reprise après échec de paiement

`P1 · M · complet` — **Recette RB10** · **Règles** R-M7, R-M11

### 1. Conception
Un paiement qui échoue ne doit **jamais** faire perdre le panier. À l'échec : réservation **maintenue** si le minuteur le permet, message expliquant le motif réel (solde insuffisant, code faux, délai dépassé, opérateur indisponible), et proposition de réessayer ou de changer de moyen.

**Le motif réel, pas un message générique.** « Le paiement a échoué » ne dit pas à l'acheteuse si elle doit recharger son compte ou réessayer dans cinq minutes.

**Le changement de moyen relit le routage** *(`F4.15`)* : « essayez Orange Money » ne s'affiche que si un prestataire couvre Orange à cet instant. Proposer un repli indisponible transforme un échec explicable en deuxième échec inexplicable.

**Le rejeu d'une patte secondaire suppose `interrogation: true`** *(`R-M7`, `R-M11`)*. Un prestataire qui ne sait pas dire le sort d'une référence n'est jamais routé sur une patte secondaire — la contrainte est vérifiée **au démarrage**, pas au premier rejeu.

### 2. Structure de code
`modules/paiement/reprise.ts` · `apps/mobile/src/features/paiement/ecrans/EcranEchecPaiement.tsx`.

### 3. Base de données
`paiement.motif_echec`, correspondance des codes prestataires vers des motifs stables et traduits.

### 4. Design
Prompt Stitch : *payment failure screen with a neutral (not alarming) illustration, a title matching the real cause — produce four frames: "Solde insuffisant" with body "Rechargez votre compte MVola et réessayez"; "Code incorrect"; "Délai dépassé"; "MVola est momentanément indisponible" with body "Essayez Orange Money ou payez à la réception"; each with a green card "Votre article est toujours réservé — 3:12" and two buttons "Réessayer" and "Changer de moyen de paiement".*

### 5. Backend
Correspondance des codes d'échec, conservation de la réservation, reprise sur la **même** commande (pas de nouvelle commande à chaque tentative — sinon l'historique se remplit de commandes fantômes).

**Tests** : les quatre motifs traduits ; réservation conservée quand le minuteur le permet ; réservation expirée pendant l'échec → message adapté et proposition de reprise si le stock est là ; 3 tentatives sur la même commande → un seul enregistrement de commande, trois paiements ; coupure à chaque étape → état cohérent *(RB10)*.

### 6. Frontend
Le message d'erreur est **actionnable**. Changement de moyen sans repasser par le panier.

```issues
feature: F4.10
titre: Reprise après échec de paiement
epic: "04"
phase: P1
prio: M
etapes: [conception, bdd, design, backend, frontend]
depend: [F4.1]
```

---

## F4.11 — Facture PDF horodatée

`P1 · M · complet` — **Règles** R-F1 à R-F4

### 1. Conception
Facture avec numéro, date, articles, prix unitaires, **remise nommée** *(R-U8)*, frais de livraison, total, identité de la boutique vérifiée, mention JP. Consultable et téléchargeable depuis la commande. Côté boutique, la même facture **plus le détail de la commission**.

**La facture n'est pas un document administratif, c'est une preuve psychologique.** Elle doit être belle et partageable. C'est souvent le premier document commercial que la boutique aura jamais émis — et le premier objet qui prouve à l'acheteuse qu'elle n'a pas acheté à un inconnu sur Facebook.

Horodatage **inaltérable** *(R-F1)*, numérotation continue, exportable pour la comptabilité de la boutique.

### 2. Structure de code
`modules/facture/{service,gabarit,pdf}.ts` · `apps/api/src/jobs/generationFacture.ts` · `apps/mobile/src/features/commandes/ecrans/EcranFacture.tsx`.

### 3. Base de données
`facture (id, commande_id UQ, numero UQ, url_pdf, emise_le)`. Numérotation par séquence dédiée, jamais par comptage.

### 4. Design
**Prompt Stitch** — préambule commun, puis :
```
Screen — invoice PDF layout (A4 portrait, shown as a document preview).
Header: the JP logo top-left, "FACTURE" top-right with the number "JP-2026-001042"
and the date "12 août 2026".
Two address blocks side by side: left "Boutique — Miora Boutique" with a small
"Vérifié par JP" badge and the shop identifiers; right "Cliente — Hanta R."
with the delivery landmark only (no full personal address).
A clean line-item table: Article, Taille, Qté, Prix unitaire, Total — two rows.
A totals block right-aligned: "Sous-total 118 000 Ar", a green line "Promo Noël
-20 % · -23 600 Ar", "Livraison 5 000 Ar", and "TOTAL PAYÉ 99 400 Ar" in a bold
bordered box.
Footer: the verified-shop line in small type ("Boutique vérifiée par JP"),
a payment line "Payé par MVola le
12 août 2026 à 19 h 42", and a light JP watermark.
Produce a second variant, the seller's copy, identical but with an extra
right-aligned block: "Commission JP 4 970 Ar" and "Montant net versé
94 430 Ar".
```

### 5. Backend
Génération asynchrone à la confirmation de paiement, `GET /commandes/:id/facture`, `GET /boutique/factures/export?periode=`.

**Tests** : numérotation continue et unique sous concurrence ; montants **exactement** ceux de la commande ; remise nommée présente ; version boutique avec commission ; **l'adresse personnelle complète n'y figure pas** *(RB8)* ; export multi-factures.

### 6. Frontend
Aperçu dans l'app, téléchargement, partage. Consultable **hors ligne** une fois téléchargée *(CDC §10.3)*.

```issues
feature: F4.11
titre: Facture PDF horodatée des deux côtés
epic: "04"
phase: P1
prio: M
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F4.1]
```

---

## F4.2 — Paiement par carte bancaire

`P1 · S · moyen` — **⚠️ décision J0 : agrégateur**

**Conception** — son usage réel est le **cadeau depuis la diaspora** *(F16.4)*, pas l'achat local. La page de paiement détecte le pays, affiche le montant converti à titre indicatif, propose la carte en premier, et annonce les frais de conversion à l'avance *(F16.10)*.

**Base de données** — `paiement.moyen = 'carte'`, `payeur_pays`, `montant_devise_origine`, `taux_indicatif`.

**Backend** — implémentation de l'interface `Prestataire` *(F4.1)*. Aucune donnée de carte ne transite par le serveur JP : redirection ou champ hébergé par l'agrégateur.

**Design** — Prompt Stitch : *card payment page (web, for the gift flow) with an amount header "55 000 Ar" and a secondary converted line "≈ 11,80 €", a hosted card field block, a fees disclosure card "Frais de conversion : 0,35 € — annoncés avant paiement", the verified-seller badge, and a primary button "Payer 11,80 €".*

**Tests** : aucune donnée de carte dans les journaux ni en base ; conversion indicative correcte ; frais annoncés **avant** *(RB7)* ; webhook idempotent.

```issues
feature: F4.2
titre: Paiement par carte bancaire
epic: "04"
phase: P1
prio: S
etapes: [conception, bdd, design, backend, frontend]
depend: [F4.1]
```

---

## F4.13 — Historique de tous les mouvements

`P1 · S · moyen` — **Décision** `DP-07`

**Conception** — journal lisible de **tous les encaissements reçus** : ventes, parts versées aux créatrices *(`DP-09`)*, prélèvements d'abonnement *(`DP-08`)*. **Ce n'est plus un relevé de portefeuille** — JP ne tient aucun solde *(`DP-07`)* — **c'est une trace**, et c'est précisément ce sur quoi repose la nouvelle promesse.

**Backend** — `GET /boutique/mouvements?curseur=`, projection lisible depuis `ecriture_financiere`.

**Design** — Prompt Stitch : *movements list with dated rows, each with an icon, a label ("Vente #1042", "Part créatrice — Ony", "Abonnement — août"), and a signed amount. No running balance anywhere: JP holds no funds.*

**Tests** : chaque ligne correspond à une écriture réelle ; **aucun solde affiché** ; pagination stable par curseur ; libellés traduits.

```issues
feature: F4.13
titre: Historique de tous les mouvements
epic: "04"
phase: P1
prio: S
etapes: [conception, design, backend, frontend]
depend: [F4.8]
```

---

