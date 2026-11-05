# Revue UX V2 — écrans mobiles

> Branche `ux-revue`, partie de `fil` (découverte, promotion et prix barré,
> création en lot, suivre une boutique, direct sans vidéo, fil
> « Abonnements »). Novembre 2026.

## Périmètre et méthode

Écrans relus dans `apps/mobile` : accueil, vitrine `/b/:ref`, fiche
`/article/:id`, panier, « Moi », boutique (`/boutique`, `/boutique/:id`,
`/boutique/lot`, `/boutique/directs`, `/boutique/directs/:id`), direct
`/direct/:id`, fil `/fil`, abonnements `/abonnements`.

Grille : les 10 heuristiques de Nielsen, puis les règles du dépôt :

- cible tactile **48 dp** minimum (`MIN_TAP_TARGET`, `@jp/ui`) ;
- contraste **4,5:1** minimum ;
- **D-22** : framboise = action (bouton, « Je prends », « En direct »,
  étiquette de promotion), violet = identité et preuve (badge vérifié),
  rouge = erreur et destruction seulement, `amount` pour l'argent ;
- **R-Z1** : aucun état porté par la seule couleur ;
- les quatre états de `@jp/ui` (chargement, erreur, hors ligne, vide) ;
- pas de tourniquet au centre d'un écran vide : des squelettes
  (`composants/liste.tsx`).

Ce qui a été corrigé reste dans `apps/mobile` : styles, regroupements,
libellés d'accessibilité, états, confirmations. Aucune route, aucun
paramètre de route, aucun hook, aucun appel d'API n'a changé. Chaque
libellé ajouté l'est en fr et en mg, dans le `libelles.ts` du domaine.

## Le composant partagé

`src/composants/etats.tsx` — sept écrans écrivaient chacun leur
« Chargement… » et leur « Réessayer » (souligné, framboise, dans une
carte, ou absent) :

| Pièce | Prend | Rôle |
|---|---|---|
| `EtatChargement` | `texte`, `lignes?` | squelette de `SquelettesLignes`, annoncé au lecteur d'écran |
| `EtatErreur` | `texte`, `horsLigne`, `reessayer`, `surReessayer` | phrase + icône (réseau ou alerte, jamais rouge) + bouton « Réessayer » |
| `EtatVide` | `titre`, `aide?`, `action?` | ce qui manque, et quoi faire |
| `BoutonSecondaire` | `libelle`, `surAppui`, `ton?`, `actif?`, `accessibilityLabel?` | contour 48 dp ; `action`, `neutre` ou `danger` |

Utilisé par : fil, découverte, « Mes abonnements », « Mes abonnées »,
« Mes directs », direct, panneau du direct, panier, vitrine et ses
onglets, fiche publique, « Mes articles », `/boutique`, `/boutique/:id`.

## Ce qui a été corrigé

| Heuristique | Problème | Écran | Correction (fichier) |
|---|---|---|---|
| 1 — État visible | Hors ligne, le panneau du direct affichait « Chargement… » sans fin | panneau du direct | `EtatErreur` hors ligne + « Réessayer » (`direct/ecrans/EcranPanneauDirect.tsx`) |
| 1 — État visible | Squelettes muets ou annoncés « … » au lecteur d'écran | accueil (découverte), vitrine, fiche | libellé de chargement fr/mg (`decouverte/composants/FilDecouverte.tsx`, `decouverte/libelles.ts`, `vitrine/ecrans/EcranVitrine.tsx`, `vitrine/ecrans/EcranFichePublique.tsx`) |
| 1 — État visible | Écran blanc pendant la lecture de la boutique | `/boutique` | page, titre, retour et squelette (`app/boutique/index.tsx`) |
| 2 — Monde réel | « Annuler » (direct jamais lancé) ouvrait « Terminer le direct ? » avec un second « Annuler » | panneau du direct | « Annuler le direct » → « Annuler ce direct ? » / « Garder » (`EcranPanneauDirect.tsx`, `direct/libelles.ts`) |
| 2 — Monde réel | L'interrupteur des promotions s'appelait « Promotions activées » même éteint | abonnements | nom stable « Notifications de promotions de {boutique} » (`abonnements/ecrans/EcranMesAbonnements.tsx`, `abonnements/libelles.ts`) |
| 3 — Contrôle | `/boutique/:id` en chargement ou en échec : texte nu, ni retour ni « Réessayer » | fiche vendeuse | `PageVerification` + `EtatErreur` (`app/boutique/[id].tsx`) |
| 3 — Contrôle | « Retour » dans « Créer en lot » perdait les photos choisies sans prévenir | lot | `DialogueConfirmation` « Quitter sans créer le lot ? » (`catalogue/ecrans/EcranLot.tsx`) |
| 4 — Cohérence | Six formes de « Réessayer » et de « Chargement… » | 7 écrans | `composants/etats.tsx` |
| 4 — Cohérence | Trois styles de bouton pour « ouvrir un écran » | « Mes articles » | un bouton plein, deux contours, une grille de raccourcis (`catalogue/ecrans/EcranMesArticles.tsx`) |
| 4 — Cohérence | Badge « ✓ Vérifiée » vert maison au lieu du `BadgeVerifie` violet (D-22) | panier | `BadgeVerifie` (`panier/composants/GroupeVendeur.tsx`) |
| 4 — Cohérence | Promotion en rouge d'alerte ; prix remisé en rouge (D-22 : promotion framboise, montant `amount`) | vignettes, fiche, direct, fil, saisie promo, « Mes articles » | `vitrine/composants/PrixArticle.tsx`, `catalogue/composants/FeuillePromo.tsx`, `catalogue/ecrans/EcranArticle.tsx`, `EcranFichePublique.tsx`, `EcranMesArticles.tsx` |
| 4 — Cohérence | « Retirer » (destructif) en framboise | panier | `LienDestructif` rouge de F0.2 (`GroupeVendeur.tsx`, `composants/boutons.tsx`) |
| 4 — Cohérence | Retour du direct sans cible fixe (hitSlop), contrairement à la vitrine et à la fiche | direct | cible 48 × 48 (`direct/ecrans/EcranDirect.tsx`) |
| 4 — Cohérence | « Pause » et « Terminer » : textes nus, rien ne les désigne comme boutons | panneau du direct | `BoutonSecondaire` neutre / danger (`EcranPanneauDirect.tsx`) |
| 5 — Prévention | « Retirer » rendait la réservation au premier appui | panier | `DialogueConfirmation` « Garder » / « Retirer » (`GroupeVendeur.tsx`, `panier/libelles.ts`) |
| 5 — Prévention | « Ne plus suivre » retirait la ligne au premier appui | abonnements | `DialogueConfirmation` (`EcranMesAbonnements.tsx`) |
| 5 — Prévention | Cibles sous 48 dp : « Ne plus suivre » (~32), « Montrer » (40), lien boutique du direct (~20), lien du fil (44), « Envoyer » du chat (44) | abonnements, panneau, direct, fil | `MIN_TAP_TARGET` / `HAUTEUR_CONTROLE` (`EcranMesAbonnements.tsx`, `EcranPanneauDirect.tsx`, `EcranDirect.tsx`, `fil/ecrans/EcranFil.tsx`, `direct/composants/ChatDirect.tsx`) |
| 6 — Reconnaissance | Dix liens empilés sans groupe | « Mes articles » | deux groupes titrés : **Gérer**, **Ma vitrine** (`EcranMesArticles.tsx`, `catalogue/libelles.ts`) |
| 6 — Reconnaissance | Modération du chat par appui long, invisible au lecteur d'écran | panneau du direct | `accessibilityActions` « longpress » (`ChatDirect.tsx`) |
| 6 — Reconnaissance | « Épuisé » dit par la seule opacité de l'image (R-Z1) | direct, « Aussi ce soir » | mot « Épuisé » affiché et lu (`EcranDirect.tsx`) |
| 7 — Efficacité | Panier vide : une phrase, aucune suite | panier | « Découvrir des articles » → onglet Accueil (`panier/ecrans/EcranPanier.tsx`, `app/(onglets)/panier.tsx`) |
| 8 — Minimalisme | Cinq boutons sur une rangée de 360 dp : « Fampahafantarana », « Faharetan’ny fandefasana » coupés au milieu du mot | « Mes articles » | grille à deux colonnes, deux lignes par case (`EcranMesArticles.tsx`) |
| 8 — Minimalisme | Rangée « Mandeha ny fihenam-bidy » + interrupteur + « Aza arahina intsony » : ~358 dp pour 328 | abonnements | la rangée passe à la ligne (`EcranMesAbonnements.tsx`) |
| 9 — Erreurs | « Mes directs » hors ligne : bandeau, mais pas de « Réessayer » | mes directs | `EtatErreur` (`direct/ecrans/EcranMesDirects.tsx`) |
| 9 — Erreurs | Erreur du panneau du direct sans « Réessayer » | panneau du direct | `EtatErreur` (`EcranPanneauDirect.tsx`) |
| 10 — Aide | « Vous n'avez encore aucun article. » sans suite | « Mes articles » | aide « Touchez Nouvel article, ou… Créer en lot » (`EcranMesArticles.tsx`) |

### Accessibilité (hors Nielsen)

| Problème | Écran | Correction (fichier) |
|---|---|---|
| « Retour » de `PageVerification` lu en français pour tout le monde | ~40 écrans | suit la langue de l'écran (`verification/composants/cadre.tsx`) |
| Étoiles vides des avis en `bordure` sur blanc : 1,4:1, distinctes par la seule couleur | vitrine, onglet Avis | étoile creuse ☆ en gris secondaire, 7:1 (`vitrine/composants/ContenusOnglets.tsx`) |
| Message masqué du chat à 45 % d'opacité : sous 4,5:1 | direct, panneau | gris secondaire barré (`ChatDirect.tsx`) |
| « ● », « › », « ⚡ », « ▦ » lus mot pour mot | accueil, fil, « Mes articles », pastille de direct | `accessibilityLabel` sans pictogramme (`fil/composants/LienFil.tsx`, `direct/composants/BandeauDirects.tsx`, `direct/composants/PastilleDirect.tsx`, `EcranFil.tsx`, `EcranMesArticles.tsx`) |
| Vignette du panier : lien sans nom (« lien ») | panier | « Voir {article} » (`GroupeVendeur.tsx`) |
| « Montrer » nommé par l'état (« À l'écran ») et pas par l'effet | panneau du direct | « Retirer de l'écran, {article} » / « Montrer, {article} » (`EcranPanneauDirect.tsx`) |
| « Envoyer » du chat sans état éteint visible | direct | gris quand il n'y a rien à envoyer (`ChatDirect.tsx`) |

## Non corrigé, à décider

1. **« En direct » en rouge ou en framboise ?** Les jetons et la plateforme
   de marque (D-22) rangent l'indicateur « En direct » dans le framboise ;
   `F1.19-vitrine-catalogue-dabord.md` §1 dessine le bandeau en rouge
   `#C62828`, et le code suit F1.19 (`PastilleDirect`, `BandeauDirects`,
   cartes du fil, ligne « à l'écran » du panneau). Les deux documents se
   contredisent : à trancher, puis à appliquer partout d'un coup.
2. **La pastille « Épuisé » en rouge** (`VignetteArticle`, voulue par
   F1.11 §148) : un article épuisé n'est ni une erreur ni une destruction.
   Même question que la précédente.
3. **Le bandeau « réservation expirée » du panier sur fond rouge pâle**
   (`fondDanger`) : la règle des bandeaux (F0.2) réserve le rouge à la
   faute de saisie ; une expiration n'en est pas une. Neutre ou pas ?
4. **« ✓ Suivi » sur la vitrine se désabonne d'un appui**, sans
   confirmation. C'est une bascule qui se refait d'un appui : garder la
   bascule, ou aligner sur la confirmation de « Mes abonnements » ? Un
   « Annuler » en bandeau (pas de confirmation, mais un retour arrière)
   demanderait que le serveur accepte de rétablir la date d'abonnement.
5. **Le retour matériel d'Android contourne la confirmation de « Créer en
   lot »** : seule la flèche de l'écran la déclenche. L'intercepter
   (`beforeRemove` de la navigation) touche à la navigation, hors du
   périmètre de cette revue.
6. **« L'envoi a échoué. Réessayez. » pour une lecture ratée** : `messageErreur`
   du catalogue retombe sur `erreurInconnue` (un message d'envoi) quand le
   serveur ne donne pas de phrase — y compris pour la liste de « Mes
   articles » et `/boutique/:id`. Il faudrait un libellé de lecture
   distinct, et décider qui choisit lequel.
7. **`/boutique` quand la lecture de la boutique échoue** : la route
   affiche la liste sans les raccourcis de la vitrine, sans dire que la
   boutique n'a pas pu être lue. Corriger demande de toucher à la
   logique de la route (`useBoutique`).
8. **Malgache à faire relire.** Tous les libellés ajoutés ici sont
   proposés, non certifiés (comme le reste des `libelles.ts`) :
   `sectionGerer`, `sectionVitrine`, `aucunArticleAide`, `lotQuitter*`,
   `lotRester` (catalogue) ; `nePlusSuivreTitre`, `nePlusSuivreTexte`,
   `annuler`, `promosA11y` (abonnements) ; `retirerTitre`, `retirerTexte`,
   `garder`, `decouvrir`, `voirArticle` (panier) ; `annulerDirect*`,
   `garder` (direct) ; `chargement` (découverte). Deux existants
   semblent faux : `LIBELLES_VITRINE.mg.chargement = 'Mandefa'`
   (« envoyer ») et `statuts.ongoing = 'EN DIRECT'` en capitales, que
   certains lecteurs d'écran épellent.
9. **Les puces de catégorie de la découverte** font 40 dp, 48 avec leur
   `hitSlop`. Conforme en surface tactile, mais plus basses que les
   autres puces de l'application (48) : à aligner si la maquette le veut.
10. **« Mes abonnements » vide** n'a pas d'action (« Découvrir des
    boutiques ») : il faudrait une nouvelle prop et choisir la cible
    (accueil, ou un futur annuaire des boutiques).

## Vérifications

Depuis `apps/mobile` : `tsc --noEmit -p .`, `eslint src app`,
`vitest run` (339 tests, verts), `prettier --check` sur les fichiers
touchés. Aucun test ne rend les composants : la revue visuelle sur un
appareil (360 dp, fr et mg) reste à faire.
