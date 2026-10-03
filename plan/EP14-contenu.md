# EP14 — Contenu et fil social

> 23 fonctionnalités · vague 2 · module `contenu`.
> Socle : [PLAN_SOCLE.md](PLAN_SOCLE.md) · gabarit détaillé : [EP00-identite.md](EP00-identite.md).

> **Règle d'or, applicable à toute l'épique : aucun contenu ne peut être publié sans au moins un article achetable attaché** *(R-K1, recette **RB5**)*.
> JP n'est pas un réseau social avec une boutique. C'est **une boutique dont le catalogue est fait de vidéos**. Une fonctionnalité de cette épique qui ne mène pas à un achat n'a pas sa place dans le produit.

**La règle d'or est une contrainte technique, pas une intention éditoriale** : elle est appliquée par transaction **et** par contrainte différée en base *(R-K1)*, et son contournement est un défaut bloquant de recette.

| ID | Fonctionnalité | Phase | Prio | Détail |
|---|---|---|---|---|
| F14.5 | **Attacher 1 à n articles à un contenu** | P1 | M | complet |
| F14.1 | Story 24 h shoppable | P1 | M | complet |
| F14.2 | Clip vertical court | P1 | M | complet |
| F14.3 | Fil « Pour toi » swipable | P1 | M | complet |
| F14.7 | **Unboxing** | P1 | M | complet |
| F14.15 | Réactions, commentaires, partages | P1 | M | complet |
| F14.17 | Statistiques d'un contenu | P1 | M | complet |
| F14.20 | Téléversement depuis la galerie | P1 | M | complet |
| **F14.22** | 🆕 **Export d'un clip ou d'une story hors JP** *(`DP-20`)* | P1 | M | complet |
| **F14.23** | 🆕 **Lien traçable par publication externe** *(`DP-20`)* | P1 | S | complet |
| F14.4 | Enregistrement et montage simple | P1 | S | moyen |
| F14.6 | Post photo « look du jour » | P1 | S | moyen |
| F14.12 | Hashtags et pages de hashtag | P1 | S | moyen |
| F14.18 | Fil « Abonnements » séparé | P1 | S | moyen |
| F14.16 | Enregistrer un contenu en favori | P1 | C | cadre |
| F14.8 | Avant / après essayage | P2 | S | moyen |
| F14.9 | Sondage « laquelle je prends ? » | P2 | S | moyen |
| F14.13 | Bibliothèque de sons ⚠️ | P2 | S | cadre |
| F14.21 | Sous-titres automatiques | P2 | S | moyen |
| F14.10 | Duo / réponse vidéo | P2 | C | cadre |
| F14.11 | Lookbook thématique | P2 | C | cadre |
| F14.14 | Brouillons et publication programmée | P2 | C | cadre |
| F14.19 | Contenu épinglé sur le profil | P2 | C | cadre |

---

## F14.5 — Attacher 1 à n articles à un contenu

`P1 · M · complet` — **Bloque toute l'épique** · **Règles** R-K1 · **Recette RB5**

### 1. Conception

**La fonctionnalité qui fait tenir toute la règle d'or.**

- **V** : attache ses propres articles.
- **C** : attache **les articles de n'importe quelle boutique** — c'est ce qui fait d'elle une affiliée *(F15.4)*. L'article attaché porte son identifiant de créatrice, donc la vente lui est rattachée.
- **A** : attache l'article qu'elle a **réellement acheté** (unboxing, look) — vérifié depuis son historique de commandes, donc **impossible d'attacher un article qu'on n'a pas acheté**.

**Trois règles d'autorisation distinctes selon le rôle**, et c'est le cœur de la complexité : la boutique est limité à son catalogue, la créatrice a accès à tout catalogue autorisant l'affiliation *(R-N3)*, l'acheteuse est limitée à ses achats confirmés.

**La contrainte de publication** *(R-K1)* : un contenu publié **doit** avoir au moins une ligne dans `contenu_article`. Appliquée dans la transaction de publication **et** par une contrainte différée en base. Le bouton « Publier » reste inactif côté client, mais **le client n'est pas la garantie** — un appel direct à l'API doit échouer aussi.

### 2. Structure de code

```
apps/api/src/modules/contenu/
├─ articlesAttaches.ts    ← autorisation par rôle, la pièce centrale
├─ publication.ts         transaction : contenu + articles, refus si vide
├─ routes.ts
└─ articlesAttaches.test.ts
apps/mobile/src/features/publication/
├─ composants/SelecteurArticles.tsx      trois modes selon le rôle
└─ composants/PastilleProduit.tsx        superposée au média
```

### 3. Base de données

Migration `..._f14_5_contenu_article` — `contenu`, `contenu_article` (CDC §3.5).

```sql
-- la contrainte différée qui garantit RB5 même en cas de bogue applicatif
CREATE OR REPLACE FUNCTION verifier_contenu_a_article() RETURNS trigger AS $$
BEGIN
  IF NEW.statut = 'publie' AND NOT EXISTS (
    SELECT 1 FROM contenu_article WHERE contenu_id = NEW.id) THEN
    RAISE EXCEPTION 'CONTENU_SANS_ARTICLE';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER contenu_doit_avoir_article
  AFTER INSERT OR UPDATE ON contenu
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION verifier_contenu_a_article();
```

Le déclencheur est **différé** : il s'évalue à la fin de la transaction, ce qui permet d'insérer le contenu puis ses articles dans le même bloc.

### 4. Design

**Prompt Stitch** — préambule commun de [PLAN_SOCLE §8](PLAN_SOCLE.md), puis :

```
Screen 1 — "Attacher des articles" (three role variants, same layout).
Vertical order: a title, a search field, and a source selector that differs by
role: for a seller, a single tab "Mon catalogue"; for a creator, two tabs
"Toutes les boutiques" and "Ma sélection", each product tile showing the shop name
and a small chip "vous gagnez 5 % — versés au paiement (DP-09)"; for a buyer, a single tab "Mes
achats" with only confirmed purchases and a muted line "Vous ne pouvez attacher
que des articles que vous avez reçus".
Then a two-column product grid with checkboxes, a running count chip "2 articles
attachés", and a pinned bottom primary button "Continuer".
Produce a blocked state: the "Publier" button disabled with an inline red line
"Attachez au moins un article pour publier".

Screen 2 — product tag floating on a clip.
A vertical video frame with a small semi-transparent product pill anchored in the
lower third: tiny thumbnail, product name truncated, price "50 000 Ar", and a
chevron. Show a second frame where the pill is expanded into a compact card with
the seller name, a verified badge, and a "Je prends" button.
```

### 5. Backend

`POST /contenus` `{ type, mediaUrl, articles[], ... }` → **422 `CONTENU_SANS_ARTICLE`** si la liste est vide.
`GET /articles-attachables?role=` — catalogue autorisé selon le rôle de l'appelant.

**Tests — RB5, à faire sur chaque type de contenu :**
- Publication sans article → **422** sur story, clip, photo, unboxing.
- Appel direct à l'API en contournant le client → refusé.
- Insertion en base contournant le service → **rejetée par le déclencheur différé**.
- Boutique attachant l'article d'un autre → 403.
- Créatrice attachant l'article d'une boutique ayant **refusé l'affiliation** *(R-N3)* → 403.
- Acheteuse attachant un article non acheté → 403 ; article acheté mais non confirmé → 403.
- Contenu de créatrice → `contenu_article.createur_id` renseigné, attribution d'affiliation fonctionnelle *(F15.4)*.

### 6. Frontend

Sélecteur à trois modes, une seule implémentation paramétrée par le rôle. Bouton « Publier » inactif tant qu'aucun article n'est attaché, **avec la raison affichée**.

```issues
feature: F14.5
titre: Attacher 1 à n articles à un contenu
epic: "14"
phase: P1
prio: M
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F1.1]
```

---

## ~~F14.7 — L'unboxing~~ ❌ supprimée *(`DP-17`)*

**Cette fonctionnalité est annulée.** La confirmation de réception en un appui
*(`UC-31`)* devient le seul chemin ; le backlog l'a rayée, et un mini-plan qui
la déclarerait encore engendrerait un ticket GitHub pour du travail décidé
mort — d'où l'absence de bloc `issues` en fin de section.

**La conception est conservée telle quelle, volontairement.** Elle documente ce
qui a été pesé et écarté ; l'effacer ferait reproposer la même idée dans six
mois sans le raisonnement qui l'a écartée. Rien de ce qui suit n'est à
construire.

> Le texte d'origine, pour mémoire : `P1 · M · complet` — **Le geste le plus
> important de la couche sociale** · **Règles** R-K2 · **⚠️ montant du crédit à
> calibrer**

### 1. Conception

**Une action, cinq résultats.**

**A** : son colis arrive → notification *« Filmez l'ouverture et gagnez X Ar de crédit »* → elle enregistre → l'article de sa commande est **attaché automatiquement** → elle dit si ça taille bien → publie. Alors :

1. sa **réception est confirmée** → clôt la commande et **alimente le score de la boutique** *(`UC-31`, `DP-07`)*. **Aucun mouvement d'argent** : il n'y a plus de séquestre à libérer ;
2. un **avis vérifié** est créé *(F6.1)* avec la note de taille ;
3. du **contenu** entre dans le fil ;
4. sa **cagnotte** est créditée *(F17.13)* ;
5. et publiquement, **JP vient de prouver qu'il livre pour de vrai**.

**V** : notifiée, voit la vidéo, peut la repartager sur sa vitrine. Un unboxing positif vaut plus que dix photos de catalogue.

**AN** : le fil d'unboxings est **la meilleure page d'accueil possible** pour quelqu'un qui doute de la plateforme. À exposer sans compte *(F0.10)*.

**Le chemin sans vidéo reste toujours disponible** : la confirmation de réception classique *(F4.5)* en un appui. **On n'oblige personne à se filmer** — et cette règle n'est pas négociable, sur un produit qui expose de jeunes femmes.

**⚠️ À calibrer** : le montant du crédit. Trop bas, personne ne filme ; trop haut, on achète du contenu à perte. **Le taux de production d'unboxings est un indicateur du pilote** *(F11.7)*.

**Point technique délicat** : les cinq effets doivent être **atomiques du point de vue de l'utilisatrice** mais **résilients** individuellement. Si la création de l'avis échoue, la confirmation de réception ne doit pas être annulée — sinon un bogue d'avis bloque le paiement de la boutique. Confirmation et crédit dans la transaction ; avis, contenu et notification en asynchrone idempotent.

### 2. Structure de code

```
apps/api/src/modules/contenu/
├─ unboxing.ts         orchestration des cinq effets
├─ unboxing.test.ts    ← chaque effet, et la résilience de chacun
apps/api/src/jobs/effetsUnboxing.ts     avis, contenu, notification boutique
apps/mobile/src/features/unboxing/
├─ ecrans/{EcranInvitation,EcranEnregistrement,EcranNoteTaille,EcranPublication}.tsx
└─ hooks/useUnboxing.ts
```

### 3. Base de données

`contenu.type = 'unboxing'`, `contenu.commande_source_id` **obligatoire** si type unboxing *(R-K2)* :

```sql
ALTER TABLE contenu ADD CONSTRAINT unboxing_a_commande
  CHECK (type <> 'unboxing' OR commande_source_id IS NOT NULL);
```

`avis.contenu_id` relie l'avis généré à la vidéo *(R-T7)*.

### 4. Design

**Prompt Stitch** — préambule commun, puis :

```
Screen 1 — unboxing invitation (push-triggered).
Vertical order: a parcel-opening illustration; title "Votre colis est arrivé !";
body "Filmez l'ouverture et recevez 2 000 Ar de crédit"; a three-line benefit list
with icons: "Votre réception est confirmée", "Vous aidez les autres clientes",
"2 000 Ar sur votre prochaine commande"; a full-width primary button "Filmer
l'ouverture (30 s)"; and — equally readable, not hidden — a secondary outline
button "Confirmer sans filmer".
The second button must never look like a lesser option.

Screen 2 — recording: a full-screen camera view with a 30-second ring timer, a
large record button, a small attached-product chip pinned at the top showing the
order's item (automatically attached, not removable), and a hint line "Montrez
l'article, dites si la taille vous va".

Screen 3 — "Comment taille cet article ?": three large option cards "Taille
petit", "Conforme", "Taille grand", then a star rating row, then a primary button
"Publier mon unboxing".

Screen 4 — success: a green check, title "Merci !", then a result list with four
green rows: "Réception confirmée — Miora va être payée", "Votre avis est publié",
"Votre vidéo est dans le fil", "2 000 Ar ajoutés à votre cagnotte"; and a primary
button "Voir ma vidéo".
```

### 5. Backend

`POST /commandes/:id/unboxing` `{ mediaUrl, note, conformiteTaille }` :
- **transaction** : confirmation de réception *(F4.5)*, création du contenu avec l'article attaché, crédit de cagnotte ;
- **asynchrone idempotent** : création de l'avis, notification de la boutique, entrée au dressing *(F17.10)*.

**Tests** : les cinq effets produits ; échec de la création d'avis → **confirmation et crédit conservés**, avis rejoué ; unboxing sans commande source → refusé par la base ; article attaché automatiquement et non modifiable ; chemin sans vidéo → confirmation seule, **pas de crédit** ; crédit versé une seule fois par commande ; contenu visible sans compte.

### 6. Frontend

Enregistrement limité à 30 s (poids, transcodage, et une vidéo courte est plus regardée). Le bouton « Confirmer sans filmer » est **visuellement équivalent**, pas relégué.

*Pas de bloc `issues` : `DP-17` a supprimé cette fonctionnalité du backlog. Le
déclarer ici la rendrait « planifiée sans être au backlog » — ce que
`pnpm couverture` refuse, à juste titre.*

---

## F14.1 / F14.2 / F14.20 — Stories, clips, téléversement

`P1 · M · complet` — **Règles** R-K3, R-K4 · **⚠️ décision J0 : chaîne vidéo**

### 1. Conception

**F14.1 — story 24 h** : photo ou vidéo de 15 s, **article attaché obligatoire** *(F14.5)*, disparaît après 24 h. **La forme la moins coûteuse à produire** : c'est celle qui remplira le fil au quotidien. L'autrice voit qui a vu et combien ont cliqué sur l'article.

**F14.2 — clip vertical** : vidéo plein écran, balayage vertical, pastille produit, achat **sans quitter le clip** (la feuille remonte, la vidéo continue derrière, comme en direct — même composant `features/achat`).

**F14.20 — téléversement** : depuis la galerie, avec file d'envoi **reprenable**. Sur un réseau intermittent, un envoi de vidéo échoue souvent : sans reprise, la créatrice abandonne.

**Chaîne vidéo** *(CDC §7)* : ingest, transcodage en plusieurs qualités, diffusion, expiration à 24 h pour les stories. **Service géré en V1**, derrière l'interface `PrestataireVideo` *(F2.3)*.

**Mode économie de données** *(F0.9)* : préchargement d'**un seul** clip à l'avance, qualité réduite, pas de lecture automatique hors Wi-Fi.

### 2. Structure de code

```
apps/api/src/modules/contenu/
├─ stories.ts · clips.ts
├─ media.ts          téléversement, transcodage, expiration
apps/api/src/jobs/{transcodage,expirationStories}.ts
apps/mobile/src/features/publication/
├─ ecrans/{EcranCapture,EcranChoixGalerie,EcranPublication}.tsx
├─ noyau/fileEnvoi.ts        ← file reprenable, morcelée
apps/mobile/src/features/clips/
├─ ecrans/EcranClips.tsx     pager vertical, un clip par écran
└─ hooks/usePrechargement.ts
```

### 3. Base de données

`contenu` (CDC §3.5) avec `type`, `duree_s`, `expire_le` (stories : +24 h), `empreinte_video` *(F19.8)*, `statistique_contenu`, `interaction`.

```sql
CREATE INDEX contenu_story_active ON contenu (auteur_id, expire_le)
  WHERE type = 'story' AND statut = 'publie';
CREATE INDEX contenu_fil ON contenu (type, publie_le DESC) WHERE statut = 'publie';
```

### 4. Design

**Prompt Stitch** — préambule commun, puis :

```
Screen 1 — stories row and story viewer.
Frame A: the top of the home feed showing a horizontal row of story circles —
each a round avatar with an accent ring for unseen ones, a grey ring for seen,
the shop or creator first name underneath, and the first circle being the user's
own with a "+" badge.
Frame B: a full-screen story viewer: segmented progress bars at the top, the
author row with avatar and name and a "Suivre" chip, the photo filling the screen,
a floating product pill in the lower third ("Robe wax bleue · 50 000 Ar" with a
chevron), and a bottom row with a reply field and a share icon. A "Vu par 84"
row appears only for the author.

Screen 2 — vertical clips feed.
A full-screen 9:16 video. Right-side vertical action column: like with a count,
comment with a count, share, and save. Bottom-left: author row, caption with
hashtags "#robelongue #noeljp", and a prominent product pill. Pinned bottom above
the safe area: a full-width primary button "Je prends 50 000 Ar".
Produce a data-saver variant: the video replaced by a sharp static poster frame
with a small play button and a chip "Mode léger — appuyez pour lire".

Screen 3 — upload queue sheet: rows per media with a thumbnail, a progress bar,
and states "Envoi 40 %", "Terminé" with a green check, "Échec — Réessayer" with a
link; plus a header line "L'envoi continue en arrière-plan".
```

### 5. Backend

`POST /contenus` (avec articles attachés) · `POST /media/televersement` (URL signée, envoi morcelé) · `GET /contenus/:id` · travail d'expiration des stories à 24 h.

**Tests** : story expirée à 24 h **exactement**, invisible ensuite ; clip publié avec article ; envoi interrompu puis reprisé → **un seul média** ; transcodage en plusieurs qualités ; mode économie → une seule qualité basse préchargée ; publication sans article → 422 *(RB5)*.

### 6. Frontend

Pager vertical avec recyclage et **libération des lecteurs hors écran** *(F13.1)* — première cause de plantage sur un fil de clips. Feuille d'achat par-dessus la vidéo qui continue *(F2.6)*.

```issues
feature: F14.1
titre: Story 24 h shoppable
epic: "14"
phase: P1
prio: M
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F14.5]
```
```issues
feature: F14.2
titre: Clip vertical court, JP Clips
epic: "14"
phase: P1
prio: M
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F14.5]
```
```issues
feature: F14.20
titre: Téléversement depuis la galerie
epic: "14"
phase: P1
prio: M
etapes: [conception, squelette, design, backend, frontend]
depend: [F14.2]
```

---

## F14.3 — Fil « Pour toi » swipable et personnalisé

`P1 · M · complet` — **Règles** R-K8

### 1. Conception

Le fil est ordonné par **sa taille** *(F0.5)*, son budget habituel, ses catégories, ses boutiques suivis, et ce qu'elle a regardé jusqu'au bout.

**Une acheteuse en 42 ne doit pas voir défiler du 36** : c'est **la première cause d'abandon d'un fil mode**, et c'est le seul critère de personnalisation qui compte vraiment au démarrage.

**Ordonnancement V1, volontairement simple et explicable** :
1. **filtre dur** — la taille disponible correspond au profil (élimination, pas pondération) ;
2. **pondération** — catégories et budget du profil, comptes suivis, fraîcheur ;
3. **signal d'usage** — contenus regardés jusqu'au bout de la même catégorie ;
4. **diversité** — pas plus de deux contenus consécutifs du même auteur.

Pas d'apprentissage automatique en V1. Un fil dont on ne peut pas expliquer l'ordre est impossible à corriger quand une boutique se plaint de ne pas être vue.

**Le quiz de style** *(F17.9)* rend le fil pertinent **dès le premier écran** — sans lui, le fil d'un nouveau compte est aléatoire, et le premier écran est celui qui décide.

### 2. Structure de code

```
apps/api/src/modules/contenu/
├─ filPourToi.ts       ordonnancement, les quatre étages
├─ filPourToi.test.ts  ← le filtre dur de taille, testé en premier
apps/mobile/src/features/fil/ecrans/EcranPourToi.tsx
```

### 3. Base de données

Index de `F14.1`. `interaction` de type `vue` avec la durée regardée — c'est le signal d'usage, et il doit être écrit sans coûter cher (par lots, asynchrone).

### 4. Design
*Voir le prompt de fil de clips en [F14.2](#f141--f142--f1420--stories-clips-téléversement).* Variante « Pour toi » : onglet actif, aucune indication de personnalisation à l'écran (elle se ressent, elle ne s'annonce pas).

### 5. Backend

`GET /fil?curseur=&type=` — pagination par curseur, charge utile minimale.

**Tests** : **une acheteuse en 42 ne reçoit aucun contenu dont l'article n'existe qu'en 36** ; pondération par catégorie vérifiée sur un jeu de référence ; pas plus de deux contenus consécutifs du même auteur ; curseur stable sous publication concurrente ; profil vide → fil générique cohérent, pas vide ; performance sur 100 000 contenus.

### 6. Frontend

Balayage vertical fluide, préchargement d'un élément (deux hors mode économie), position conservée au retour.

```issues
feature: F14.3
titre: Fil Pour toi swipable et personnalisé
epic: "14"
phase: P1
prio: M
etapes: [conception, squelette, design, backend, frontend]
depend: [F14.2, F0.5]
```

---

## F14.17 — Statistiques d'un contenu

`P1 · M · complet` — **Règles** R-K15

### 1. Conception

Par contenu : vues, **durée moyenne regardée**, clics vers l'article, « Je prends », ventes, **gains**.

**L'entonnoir complet, pas un compteur de vues** *(R-K15)*. C'est ce qui distingue JP d'un réseau social : ici, une créatrice sait combien elle a fait gagner, pas combien elle a été vue. Un compteur de vues ne se monétise pas et n'aide pas à décider quoi publier ensuite.

**Cet entonnoir s'arrête à la frontière de JP.** Un contenu publié sur Facebook *(F14.22)* y est regardé, et ces vues-là sont hors de portée. Ce qui en revient — visites et ventes — est compté à part par `F14.23`, dans une section distincte. **Les deux ne s'additionnent jamais** : mélanger une vue mesurée et une visite mesurée produirait un taux de conversion faux.

### 2. Structure de code
`modules/contenu/statistiques.ts` · `apps/mobile/src/features/contenu/ecrans/EcranStatsContenu.tsx`.

### 3. Base de données
`statistique_contenu` (CDC §3.5), mise à jour par agrégation asynchrone depuis `interaction` et les commandes attribuées — **jamais en synchrone** sur une vue.

### 4. Design
**Prompt Stitch** — préambule commun, puis :
```
Screen — "Statistiques de ce contenu".
Vertical order: a thumbnail row with the clip preview, its caption and publish
date; then a funnel visualisation as five stacked horizontal bars of decreasing
width, each with a label, a number and a conversion percentage from the previous
step: "Vues 12 400", "Regardé en entier 3 100 (25 %)", "Clics sur l'article
820 (26 %)", "Je prends 96 (12 %)", "Ventes confirmées 74 (77 %)";
then a highlighted earnings card in accent color: "Vos gains : 37 000 Ar";
then a two-row comparison "Votre moyenne : 18 000 Ar par clip" and "Meilleur
clip : 62 000 Ar";
then a muted insight line "Vos clips publiés entre 19 h et 21 h convertissent
deux fois mieux."
The earnings figure must be the largest number on the screen — not the views.
```

### 5. Backend
`GET /contenus/:id/statistiques` · `GET /createur/statistiques?periode=`.

**Tests** : entonnoir cohérent (chaque étage ≤ le précédent) ; gains égaux à la somme des commissions des ventes attribuées ; agrégation asynchrone n'impactant pas la latence de lecture d'un contenu ; attribution correcte via `contenu_article.createur_id`.

### 6. Frontend
Le montant des gains est **le plus gros chiffre de l'écran**. C'est une décision de conception, pas de mise en page : c'est la promesse faite à la créatrice.

```issues
feature: F14.17
titre: Statistiques d'un contenu, vues vers ventes
epic: "14"
phase: P1
prio: M
etapes: [conception, bdd, design, backend, frontend]
depend: [F14.5, F15.4]
```

---

## F14.22 — Export d'un clip ou d'une story pour publication hors JP

`P1 · M · complet` — **Dépend de** F14.2, F14.20, F7.11 · **Décision** `DP-20` · **Bloque** F14.23

### 1. Conception

Le contenu produit dans JP y reste. `F7.11` partage **une adresse** ; le fil Facebook pousse la vidéo native et enterre les liens sortants. Pour aller chercher l'audience là où elle est, il faut sortir **le fichier**, pas l'adresse.

- **B / C** : publie son clip ou sa story dans JP → « Publier aussi sur Facebook » → JP compose le fichier **sur le téléphone**, y ajoute une fin de 2 s portant le nom de la boutique et l'adresse courte, remplit le presse-papiers avec la légende, ouvre la feuille de partage native. Elle colle, elle publie.
- **A** : rien. L'export est un geste d'auteur.

> ### Le point de conception : le montage est local
>
> La source est déjà sur l'appareil — c'est celle que `F14.20` vient d'envoyer.
> Si JP renvoyait le fichier transcodé, la boutique paierait l'envoi **puis** le
> téléchargement : deux fois le volume, sur des données mobiles achetées à
> l'unité. **Le serveur ne renvoie jamais la vidéo.** Il renvoie la légende, le
> lien court et les paramètres de la fin de clip ; le téléphone fait le reste.
>
> Corollaire assumé : **l'export n'existe que tant que la source est sur
> l'appareil.** Après une réinstallation, une galerie vidée ou une publication
> faite depuis un autre téléphone, le bouton propose le partage de lien `F7.11`
> à la place, et dit pourquoi.

**La légende est pré-remplie, jamais imposée** : nom de l'article, prix en Ariary, lien court, puis les hashtags du contenu. Elle reste modifiable — une boutique écrit à ses clientes mieux qu'un gabarit.

**Cas d'échec**

| Cas | Comportement |
|---|---|
| Source absente de l'appareil | repli sur `F7.11`, message explicite sur la raison |
| Composition impossible (mémoire, codec) | partage du fichier d'origine sans fin de clip, lien conservé dans la légende |
| Presse-papiers refusé par le système | la légende reste affichée et sélectionnable à la main |
| Aucune application de partage | la feuille native liste ce qui est installé — JP ne teste pas la présence de Facebook et n'a pas à la connaître |

**Hors périmètre, explicitement** — la publication automatique sur la page Facebook. Elle suppose l'API Graph, la permission `pages_manage_posts`, une App Review Meta et un OAuth de page par boutique. C'est un chantier, pas une case à cocher, et il ne devient justifiable qu'une fois que `F14.23` aura montré que le canal convertit.

### 2. Structure de code

```
apps/api/src/modules/contenu/
└─ export.ts                     légende, lien court, paramètres de fin de clip

apps/mobile/src/features/publication/
├─ ecrans/EcranExport.tsx        aperçu, légende modifiable, bouton de partage
├─ noyau/montageLocal.ts         concaténation source + fin de clip, sur l'appareil
├─ noyau/finDeClip.ts            rendu des 2 s : nom de boutique, adresse courte
└─ api/export.ts
```

`montageLocal.ts` est la seule pièce délicate : elle s'appuie sur le module de traitement vidéo d'Expo, et **échoue proprement** — un export raté rend le fichier d'origine, il ne bloque jamais la publication.

### 3. Base de données

**Aucune migration.** L'export ne crée pas d'objet : il produit un `ShareLink` *(F14.23)* et un fichier qui ne vit que sur le téléphone. `contenu` est inchangé.

### 4. Design

**Prompt Stitch** — préambule commun, puis :

```
Screen — "Publier hors de JP".
Vertical order: a 9:16 video preview card at the top showing the clip with a
small overlaid badge in the lower right reading "boutique.jp/a/K3F2" to preview
the end card; then a section label "Légende" above a multi-line editable text
area pre-filled with "Robe wax bleue — 50 000 Ar\njp.mg/a/K3F2\n#robelongue
#noeljp", with a trailing "Copier" ghost button; then a muted helper line "La
légende est copiée : collez-la dans Facebook."; then a full-width primary button
"Partager la vidéo" and a secondary text button "Partager seulement le lien".
Include a variant state where the source video is no longer on the device: the
preview card is replaced by a muted panel with an info icon and the text "La
vidéo n'est plus sur ce téléphone — vous pouvez encore partager le lien", the
primary button being "Partager le lien".
```

Les quatre états : composition en cours *(barre de progression, annulable)*, prête, échec de composition *(repli proposé, pas une impasse)*, source absente.

### 5. Backend

`GET /contenus/:id/export` → `{ legende, lienCourt, codePartage, finDeClip: { nomBoutique, adresseCourte } }`.

L'appel **crée le `ShareLink`** *(F14.23)* et le renvoie. Idempotent par `(contenuId, canal)` : réexporter le même clip vers le même canal rend le même code, sinon les statistiques se fragmentent en autant de tentatives.

**Tests** : légende contenant le prix en Ariary entier ; deux appels successifs → un seul `ShareLink` ; contenu d'une autre boutique → 403 ; contenu non publié → 409.

### 6. Frontend

La composition tourne **hors du fil d'interface** et reste annulable. Le bouton secondaire « Partager seulement le lien » est toujours présent : c'est le chemin de repli, et il ne doit jamais être caché derrière un échec.

**Tests** : composition réussie → fichier au format attendu ; source absente → variante affichée, bouton principal changé ; annulation en cours de composition → aucun fichier laissé sur l'appareil.

```issues
feature: F14.22
titre: Export d'un clip ou d'une story pour publication hors JP
epic: "14"
phase: P1
prio: M
etapes: [conception, squelette, design, backend, frontend]
depend: [F14.2, F14.20, F7.11]
```

---

## F14.23 — Lien traçable par publication externe

`P1 · S · complet` — **Dépend de** F14.22, F14.17 · **Décision** `DP-20`

### 1. Conception

`F14.17` mesure un entonnoir complet — vues, clics, « Je prends », ventes — **pour un contenu regardé dans JP**. Un clip publié sur Facebook est regardé sur Facebook : ces vues-là, JP ne les verra jamais, et prétendre le contraire produirait un chiffre faux.

**Ce que JP peut voir est plus étroit et parfaitement vrai** : les clics sur son propre lien, et les commandes qui en découlent.

- **B / C** : sur l'écran de statistiques du contenu, une section « Hors de JP » — une ligne par canal : `Facebook · 312 clics · 11 commandes · 340 000 Ar`.
- **B** : sait donc quel clip travaille, et lequel ne travaille pas. C'est la seule information qui permet de décider quoi publier la semaine suivante.

**L'attribution** : le lien porte le code du `ShareLink`, déposé en session à l'ouverture de la page. Une commande passée dans la fenêtre d'attribution l'incrémente. **La fenêtre est celle de l'affiliation** *(`R-N2`, 7 jours)* — deux fenêtres différentes dans le même produit donneraient deux chiffres inconciliables pour la même vente.

**L'invariant qui protège le chiffre** : `ShareLink.orders` ne compte que des commandes **payées**. Compter les commandes créées gonflerait le canal de tout ce qui expire *(F3.10)*.

> ### Ce que cette fonctionnalité rend possible, et qui est le vrai sujet
>
> Sans elle, la stratégie « se brancher sur Facebook » n'est pas mesurable, donc
> pas pilotable, donc pas réfutable. Avec elle, la question « est-ce que
> l'audience Facebook achète sur JP ? » reçoit un nombre au bout de deux
> semaines. C'est le même reproche que le backlog faisait déjà à `F2.21` : **la
> mesure est la partie non négociable.**

### 2. Structure de code

```
apps/api/src/modules/contenu/
├─ export.ts              ← crée le lien (F14.22)
└─ statistiques.ts        ← section « hors de JP »

apps/api/src/modules/commande/attribution.ts   ← incrémente à l'encaissement
apps/web/src/features/redirection/             ← /a/:code → fiche, dépôt du code
apps/mobile/src/features/contenu/composants/BlocHorsJp.tsx
```

`attribution.ts` est **partagé avec l'affiliation** *(F15.4)* : une seule lecture du code déposé, deux effets — la commission de la créatrice et le compteur du lien.

### 3. Base de données

**Aucune migration.** `share_link` existe déjà *(`code`, `creator_id`, `target_type`, `target_id`, `channel`, `clicks`, `signups`, `orders`)*. `channel` porte `facebook`, `whatsapp`, `messenger`, `autre`. Un index est ajouté si la lecture par contenu se révèle chaude — `share_link_target_idx` existe déjà et suffit.

### 4. Design

**Prompt Stitch** — préambule commun, puis :

```
Screen — addition to the content statistics screen.
Below the existing in-app funnel, a separated section with the header "Hors de
JP" and a muted subtitle "Nous ne voyons pas les vues sur Facebook, seulement
les visites et les ventes." Then one row per channel, each with a small channel
glyph, the channel name, and three figures laid out in columns: "312 visites",
"11 commandes", "340 000 Ar". Include an empty state for the section: a muted
panel with the text "Ce contenu n'a pas encore été publié hors de JP" and a
ghost button "Publier sur Facebook".
```

Le sous-titre n'est pas décoratif : il empêche la boutique de lire « 312 » comme un nombre de vues et de conclure que Facebook ne lui apporte rien.

### 5. Backend

`GET /contenus/:id/statistiques` gagne `horsJp: [{ canal, clics, commandes, montant }]` · `GET /a/:code` *(web)* → 302 vers la cible, dépôt du code, `clicks++`.

**Le compteur de clics n'authentifie rien** : la redirection est publique et incrémente sur présentation d'un code. Elle est donc **plafonnée par adresse et par code** — sans ce plafond, n'importe qui gonfle le chiffre d'une boutique, et c'est exactement le défaut relevé sur `verifierJeton` en `F0.2` : un écrit déclenchable par un inconnu.

**Tests** : commande payée dans la fenêtre → `orders` incrémenté une fois ; commande annulée → non comptée ; réservation expirée → non comptée ; deux ouvertures du même lien par la même adresse en une minute → un seul clic ; code inconnu → 404, pas de création.

### 6. Frontend

La section « hors de JP » est **repliée par défaut** tant qu'aucun export n'a eu lieu, pour ne pas ouvrir l'écran sur un tableau vide.

**Tests** : contenu jamais exporté → état vide avec l'action ; montants en Ariary entiers ; canaux triés par commandes décroissantes.

```issues
feature: F14.23
titre: Lien traçable par publication externe
epic: "14"
phase: P1
prio: S
etapes: [conception, design, backend, frontend]
depend: [F14.22, F14.17]
```

---

## F14.15 — Réactions, commentaires, partages

`P1 · M · complet` — **Règles** R-K13, R-X1, R-X2

**Conception** — réactions, commentaires, partage vers WhatsApp *(F7.11)*. **La restriction des commentaires est disponible dès la première publication** *(F19.2, R-X2)* — abonnés seulement, ou désactivés. À concevoir dès la V1, **pas après le premier incident** : une créatrice qui vit un premier incident ne revient pas.

Filtrage automatique **avant** affichage *(R-X1)*, en malgache et en français.

**Base de données** — `interaction` (CDC §3.5), `contenu.commentaires_ouverts(tous|abonnes|aucun)`.

**Backend** — `POST /contenus/:id/interactions`, `POST /contenus/:id/parametres-commentaires`. Compteurs dénormalisés sur `statistique_contenu`.

**Design** — Prompt Stitch : *comments sheet over a clip, with the author's own comment pinned at top, comment rows with avatar, first name, text and a like count, a "Réponse de l'autrice" indented row, and a compose field; plus a restricted state showing a centered muted card "L'autrice a limité les commentaires à ses abonnés" with a "Suivre" button; plus a disabled state "Les commentaires sont désactivés"; plus a filtered-comment placeholder "Message masqué automatiquement".*

**Tests** : filtrage avant affichage ; restriction par abonnés respectée ; commentaires désactivés → écriture refusée côté serveur ; compteurs exacts ; blocage *(F0.12)* filtre les commentaires.

```issues
feature: F14.15
titre: Réactions, commentaires, partages sur un contenu
epic: "14"
phase: P1
prio: M
etapes: [conception, bdd, design, backend, frontend]
depend: [F14.2, F19.1, F19.2]
```

---

## F14.12 — Hashtags et pages de hashtag

`P1 · S · moyen`

**Conception** — appui sur `#robelongue` → page rassemblant clips, stories et articles. Les hashtags servent aussi de socle aux **événements** *(F20.3)* et aux défis sponsorisés *(F17.6, F18.6)*.

**Base de données** — `hashtag (id, libelle UQ, nb_contenus)`, `contenu_hashtag (contenu_id, hashtag_id)`.

**Backend** — `GET /hashtags/:libelle`, extraction à la publication, normalisation (minuscules, sans accent).

**Design** — Prompt Stitch : *hashtag page with a header "#noeljp · 128 contenus", an optional event banner when the hashtag belongs to an event, tabs "Populaires · Récents · Articles", and a three-column media grid with play icons and view counts.*

**Tests** : extraction et normalisation ; page mêlant contenus et articles ; hashtag d'événement affichant la bannière *(F20.7)*.

```issues
feature: F14.12
titre: Hashtags et pages de hashtag
epic: "14"
phase: P1
prio: S
etapes: [conception, bdd, design, backend, frontend]
depend: [F14.2]
```

---

## F14.18 — Fil « Abonnements » séparé du fil « Pour toi »

`P1 · S · moyen` — **Voir** [F7.17](EP07-communaute.md#f717--fil-abonnements-alimenté-aussi-par-les-nouveautés-catalogue-)

**Conception** — deux onglets distincts. Le fil « Abonnements » est enrichi des **nouveautés catalogue, promotions et événements** *(F7.17, R-Q5)* — sans quoi l'abonnement à une boutique qui ne diffuse pas de direct ne sert à rien.

Ce mini-plan couvre la **structure à deux onglets** et la conservation de l'état de défilement ; `F7.17` couvre l'agrégation multi-sources.

**Tests** : bascule d'onglet conservant la position ; fil abonnements vide → suggestions marquées comme telles.

```issues
feature: F14.18
titre: Fil Abonnements séparé du fil Pour toi
epic: "14"
phase: P1
prio: S
etapes: [conception, design, frontend]
depend: [F7.17]
```

---

## F14.4 — Enregistrement et montage simple dans l'application

`P1 · S · moyen`

**Conception** — enregistrement, découpe, recadrage vertical, réglage de vitesse. **Rien de plus en V1** : le montage avancé est explicitement écarté du lancement, et il est très coûteux en performance sur un appareil d'entrée de gamme.

**Backend** — transcodage côté serveur *(F14.2)*. Le montage côté client se limite à des opérations que l'appareil supporte.

**Design** — Prompt Stitch : *simple in-app editor with a timeline strip of frames, trim handles at both ends showing the resulting duration "0:22", a speed chip row "0,5× · 1× · 2×", a "Recadrer" toggle, and a primary button "Suivant"; deliberately minimal, no layers, no effects.*

**Tests** : découpe et recadrage sur l'appareil de référence sans dépassement mémoire ; vidéo produite conforme aux contraintes de durée et de poids.

```issues
feature: F14.4
titre: Enregistrement et montage simple dans l'application
epic: "14"
phase: P1
prio: S
etapes: [conception, design, frontend]
depend: [F14.2]
```

---

## F14.6 — Post photo « look du jour »

`P1 · S · moyen`

**Conception** — publication photo avec articles attachés, sans vidéo. Forme la plus accessible pour qui ne veut pas se filmer — et il y a beaucoup de gens dans ce cas. Alimenté aussi par le dressing *(F17.11)*.

**Base de données** — `contenu.type = 'photo'`.

**Design** — Prompt Stitch : *photo post composer with a square image, a caption field, an attached-products strip with two thumbnails, a hashtag suggestion row, and a primary "Publier"; plus the published post as it appears in the feed with tappable product pills placed on the image.*

**Tests** : publication avec article ; sans article → 422 *(RB5)* ; pastilles positionnables sur l'image.

```issues
feature: F14.6
titre: Post photo look du jour
epic: "14"
phase: P1
prio: S
etapes: [conception, design, backend, frontend]
depend: [F14.5]
```

---

## F14.21 — Sous-titres automatiques

`P2 · S · moyen`

**Conception** — génération automatique en **malgache et en français**, corrigeable par l'autrice.

**Sans sous-titres, une part importante du contenu n'est pas consommable** : on regarde dans les transports, au bureau, avec de l'entourage. C'est une fonctionnalité d'audience, pas d'accessibilité seulement.

**Base de données** — `contenu_soustitre (contenu_id, langue, contenu_vtt, genere_le, corrige_le)`.

**Backend** — travail de transcription après transcodage. **Le malgache est mal couvert par les services de transcription** : à vérifier en J0, et prévoir la saisie manuelle comme repli acceptable plutôt qu'une transcription fausse.

**Design** — Prompt Stitch : *subtitle editor with the video on top, a scrollable list of timed caption rows each editable inline, a language tab row "Malagasy · Français", and a primary "Enregistrer"; plus the player with captions displayed in a readable band at the lower third.*

**Tests** : génération dans les deux langues ; correction sauvegardée ; affichage lisible sur petit écran ; contenu sans transcription possible → publication non bloquée.

```issues
feature: F14.21
titre: Sous-titres automatiques
epic: "14"
phase: P2
prio: S
etapes: [conception, bdd, design, backend, frontend]
depend: [F14.2]
```

---

## F14.8 — Avant / après essayage

`P2 · S · moyen`

**Conception** — deux médias comparés dans un même contenu, avec un curseur. Usage réel : montrer un vêtement porté contre la photo de catalogue — c'est exactement l'information qui manque à l'acheteuse.

**Base de données** — `contenu.media_secondaire_url`.

**Design** — Prompt Stitch : *before/after content with a vertical draggable divider over two stacked images, labels "Photo de la boutique" and "Sur moi", and the attached product pill below.*

```issues
feature: F14.8
titre: Avant / après essayage
epic: "14"
phase: P2
prio: S
etapes: [conception, bdd, design, backend, frontend]
depend: [F14.6]
```

---

## F14.9 — Sondage « laquelle je prends ? »

`P2 · S · moyen`

**Conception** — deux ou trois articles proposés, les amies votent, l'autrice achète la gagnante. Produit à la fois de l'engagement, de la preuve sociale, et **une intention d'achat mesurable** — les boutiques voient les résultats agrégés, signal gratuit sur ce qui va se vendre.

**Base de données** — `sondage (contenu_id, options jsonb)`, `sondage_vote (sondage_id, utilisateur_id, option_index)`.

**Design** — Prompt Stitch : *poll content showing two or three product cards side by side with vote buttons and, after voting, horizontal result bars with percentages and a "Vous avez voté" chip; plus the author's view with a "Acheter la gagnante" button.*

**Tests** : un vote par personne ; résultats agrégés visibles de la boutique sans identités.

```issues
feature: F14.9
titre: Sondage laquelle je prends
epic: "14"
phase: P2
prio: S
etapes: [conception, bdd, design, backend, frontend]
depend: [F14.6]
```

---

## F14.16 — Enregistrer un contenu en favori

`P1 · C · cadre`

**Conception** — favoris personnels, distincts de la liste d'envies *(F7.13)* qui porte des articles. Un favori porte un **contenu** ; l'article reste accessible depuis lui.

**Impact base de données** — `interaction` de type `favori`.

```issues
feature: F14.16
titre: Enregistrer un contenu en favori
epic: "14"
phase: P1
prio: C
etapes: [conception, backend, frontend]
depend: [F14.15]
```

---

## F14.13 — Bibliothèque de sons et de musique ⚠️

`P2 · S · cadre` — **décision ouverte n° 11**

**La décision avant la conception.** Les droits musicaux sont un **risque juridique réel**, pas une contrainte de confort.

**Recommandation V1** : bibliothèque restreinte de sons libres de droits ou sous licence, plus le son d'origine de la vidéo. **Pas de catalogue commercial tant qu'il n'y a pas de licence.**

**Impact base de données** — `son (id, titre, auteur, licence, url, nb_utilisations)`, `contenu.son_id`.

**Point d'attention** — un son devient cliquable et rassemble les clips qui l'utilisent, ce qui en fait un mécanisme de découverte. Attrayant, mais à ne pas ouvrir avant d'avoir la licence : retirer un son déjà utilisé par 200 clips signifie casser 200 contenus.

```issues
feature: F14.13
titre: Bibliothèque de sons et de musique
epic: "14"
phase: P2
prio: S
etapes: [conception, bdd, backend, frontend]
depend: [F14.2]
```

---

## F14.10 / F14.11 / F14.14 / F14.19 — Duo, lookbook, brouillons, épinglage

`P2 · C · cadre`

**F14.10 — Duo / réponse vidéo** : répondre à un clip par un clip. Mécanisme d'engagement fort, mais **risque de harcèlement** : la réponse vidéo non consentie est un vecteur connu. À n'ouvrir qu'avec un réglage d'autorisation par l'autrice *(F19.2)*, dès la conception.

**F14.11 — Lookbook thématique** : collection éditoriale de contenus et d'articles. Se rapproche de « Ma sélection » *(F15.3)* et de « JP Sélect » *(F18.1)* — à concevoir avec eux pour ne pas produire trois mécanismes de collection.

**F14.14 — Brouillons et publication programmée** : `contenu.statut = 'brouillon'` et `publie_le` futur. Utile aux créatrices régulières ; se combine avec le rendez-vous récurrent *(F17.4)*.

**F14.19 — Contenu épinglé sur le profil** : trois contenus au maximum en tête de profil. Au-delà, l'épinglage ne signifie plus rien.

```issues
feature: F14.10
titre: Duo et réponse vidéo
epic: "14"
phase: P2
prio: C
etapes: [conception, bdd, backend, frontend]
depend: [F14.2, F19.2]
```
```issues
feature: F14.11
titre: Lookbook thématique
epic: "14"
phase: P2
prio: C
etapes: [conception, bdd, backend, frontend]
depend: [F15.3]
```
```issues
feature: F14.14
titre: Brouillons et publication programmée
epic: "14"
phase: P2
prio: C
etapes: [conception, bdd, backend, frontend]
depend: [F14.2]
```
```issues
feature: F14.19
titre: Contenu épinglé sur le profil
epic: "14"
phase: P2
prio: C
etapes: [conception, bdd, backend, frontend]
depend: [F14.2]
```

---

*Épique suivante : [EP15-createurs](EP15-createurs.md).*
