# Guide de test — chaque fonctionnalité de JP

Une fiche par fonctionnalité : **où aller**, **quoi faire**, **ce qu'on doit voir**. Cochez au fur et à mesure. Si un résultat diffère, notez l'écran, l'action et le message, avec une capture si possible.

## Avant de commencer

**Deux téléphones, ou deux comptes :**
- **A**, l'acheteuse ;
- **B**, la boutique.

Plusieurs fonctionnalités se voient des deux côtés : abonnements, direct, commandes.

**Où tester :**
- **Sur votre PC (Expo Go)** : API locale + ngrok, `OTP_EN_CLAIR=1`. Le code de connexion s'affiche dans le terminal de l'API.
- **Sur l'APK (EAS)** : API sur Render (voir `DEPLOIEMENT.md`). Le code arrive **par courriel** : utilisez de vraies adresses. Les comptes de démo `@demo.jp.test` ne reçoivent pas de courriel.

**Données de démo (local)** : `pnpm db:demo`. Elle crée 3 boutiques, des articles en ligne, et une robe en promotion pendant 7 jours. Comptes : `hanta@demo.jp.test`, `tiana@demo.jp.test`, `rado@demo.jp.test`.

**Pour vérifier les fins de promotion et les réservations expirées, lancez aussi les travailleurs** : `pnpm --filter @jp/api travailleurs`.

---

## 1. Compte et réglages

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 1.1 | Connexion par code | Ouvrir l'app → saisir son courriel → « Recevoir le code » → saisir le code | Arrivée sur l'**Accueil** avec 4 onglets (Accueil, Panier, Commandes, Moi) |
| 1.2 | Mauvais code | Saisir un faux code 3 fois | Message clair, attente imposée après plusieurs essais |
| 1.3 | Profil | Moi → Profil → prénom, tailles, mesures → Enregistrer | Valeurs gardées après fermeture et réouverture de l'app |
| 1.4 | Langue | Moi → Langue → Malagasy | Tous les écrans passent en malgache, messages d'erreur du serveur compris |
| 1.5 | Économie de données | Moi → Économie de données → activer | Bandeau de confirmation ; images plus légères |
| 1.6 | Adresses | Moi → Adresses → ajouter (quartier, repères, téléphone) | L'adresse apparaît et devient sélectionnable au panier |
| 1.7 | Téléphone | Moi → Téléphone → ajouter un numéro | Code reçu, numéro vérifié |
| 1.8 | Changer de courriel | Moi → Courriel → nouvelle adresse → code | Courriel changé ; un avertissement part à l'ancienne adresse |
| 1.9 | Appareils | Moi → Appareils | La session en cours est listée ; « déconnecter » une autre session fonctionne |
| 1.10 | Blocages | Vitrine d'une boutique → bloquer → Moi → Blocages | La boutique apparaît, se débloque |
| 1.11 | Désactiver puis réactiver | Moi → Compte → Désactiver → se reconnecter | Bandeau « compte désactivé », réactivation possible |
| 1.12 | Suppression programmée | Moi → Compte → Supprimer | Bandeau avec la date ; « Annuler la suppression » fonctionne |
| 1.13 | Déconnexion | Moi → Se déconnecter | Retour à l'écran de connexion |
| 1.14 | Hors ligne | Couper le réseau, naviguer | Bandeau « pas de connexion », aucun écran blanc ; reprise au retour du réseau |

## 2. Découvrir et chercher (V2-1)

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 2.1 | Accueil | Ouvrir l'onglet Accueil | Catégories, boutiques vérifiées, nouveautés ; défilement continu (page suivante) |
| 2.2 | Catégorie | Toucher une catégorie | Les nouveautés se filtrent ; la puce est cochée |
| 2.3 | Recherche | Taper « robe » | Les résultats arrivent après une courte pause, avec « n résultats » ; « robe » trouve aussi « Robé » |
| 2.4 | Recherches récentes | Valider une recherche, vider le champ, toucher le champ | « Recherches récentes » s'affiche ; une ligne la relance ; « Effacer » vide la liste |
| 2.5 | Filtres | « Filtres » → taille M, budget 10 000–50 000, état « Très bon » → Voir les résultats | Résultats conformes ; la puce affiche « Filtres (3) » |
| 2.6 | Budget inversé | Min 50 000, max 10 000 | Erreur sous les champs, bouton éteint |
| 2.7 | Tri | Trier : prix croissant, puis décroissant | L'ordre suit ; le défilement continue dans le même ordre |
| 2.8 | Aucun résultat | Chercher « zzzz » | État vide avec « Tout effacer » |

## 3. Vitrine et fiche article

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 3.1 | Vitrine | Toucher une boutique | En-tête (nom, badge vérifiée, abonnées, délai d'expédition), onglets Articles, Directs, Avis, À propos |
| 3.2 | Partage | ↗ sur la vitrine | Le lien `…/b/<slug>` se partage |
| 3.3 | Fiche | Toucher un article | Photos, prix, tailles (les épuisées **barrées**, pas cachées), état, mesures, délai |
| 3.4 | Prix barré (V2-2) | Ouvrir la robe en promotion (démo) | Prix payé en rouge, ancien prix barré, « −20 % », « Promotion jusqu'au … » |
| 3.5 | Comparaison des mesures | Profil avec mesures → fiche mesurée | « Proche de vos mesures » ou « plus petit », selon le cas |

## 4. Acheter

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 4.1 | Je prends | Fiche → Je prends → taille → quantité → confirmer | « Il est à vous pendant 30 minutes » + minuteur |
| 4.2 | Sans compte | Se déconnecter, ouvrir un lien d'article, Je prends | Réservation posée ; « Créer mon compte pour payer » ; après inscription, la même réservation est retrouvée |
| 4.3 | File d'attente | Dernière pièce réservée par A ; B fait Je prends | B voit « Vous êtes 1ʳᵉ en file » ; quand la réservation de A expire, B passe en réservation active |
| 4.4 | Panier | Onglet Panier | Lignes groupées par boutique, minuteurs, frais selon l'adresse, total ; un article en promo montre l'ancien prix barré |
| 4.5 | Retirer | Panier → retirer une ligne | Ligne retirée, stock rendu |
| 4.6 | Payer avec Papi | Panier → Payer → lien Papi | Paiement mobile money, puis commande « payée » (réel : 300 Ar minimum) |
| 4.7 | Payer avec MVola via C4M | Panier → Payer → MVola → numéro | Demande reçue sur le téléphone MVola ; après validation, commande « payée » (relecture toutes les 4 s) |
| 4.8 | Paiement refusé | Numéro MVola invalide | « MVola a refusé la demande », rien débité |

## 5. Commandes et après-vente

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 5.1 | Mes commandes | Onglet Commandes | Liste avec statuts (payée, en préparation, expédiée, livrée) |
| 5.2 | Détail | Toucher une commande | Lignes, total, suivi, délai annoncé |
| 5.3 | Remise en main propre | Commande → Remise | Fil de messages avec la boutique, code de remise |
| 5.4 | Confirmer la réception | Commande livrée → Confirmer | Statut « confirmée » |
| 5.5 | Avis | Commande confirmée → Noter | Note et commentaire visibles dans l'onglet Avis de la vitrine |
| 5.6 | Signaler un problème | Commande → Signaler → motif + photos | Signalement créé ; la boutique le voit |
| 5.7 | Annuler | Commande non payée → Annuler | Commande annulée, réservations rendues |

## 6. Notifications

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 6.1 | Boîte | Moi → Notifications | Liste, non lues en gras, pastille sur l'onglet ; « tout marquer lu » fonctionne |
| 6.2 | Appui | Toucher une notification de commande, d'article ou de direct | L'écran concerné s'ouvre |
| 6.3 | Push (APK seulement) | Payer une commande (côté B) | Notification sur le téléphone de B (Firebase configuré) |

## 7. Boutique — vendre

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 7.1 | Ouvrir sa boutique | Moi → Vendre sur JP → nom | Lien `…/b/<slug>` proposé ; écran « Mes articles » |
| 7.2 | Nouvel article | Nouvel article → photos (1 à 8) → nom, prix, catégorie, état, mesures → Enregistrer | Brouillon créé ; « Pour mettre en ligne, il manque… » tant qu'un champ obligatoire manque |
| 7.3 | Mettre en ligne | Fiche → Mettre en ligne | Pastille « En ligne » ; l'article apparaît dans la vitrine et dans les nouveautés |
| 7.4 | Tailles et quantités | Fiche → Tailles et quantités → grille | Variantes créées ; une taille épuisée apparaît barrée côté acheteuse |
| 7.5 | Création express | ⚡ Création express → photo + prix + quantité | Article créé avec un nom provisoire daté |
| 7.6 | Stock | Stock → corriger une quantité (motif) | Historique des mouvements à jour ; alerte de seuil |
| 7.7 | Masquer / brouillon | Fiche → Masquer | Disparaît des listes, reste joignable par son lien |
| 7.8 | **Promotion (V2-2)** | Fiche → Mettre en promotion → prix plus bas → 7 jours → Lancer | « −x % jusqu'au … » ; prix barré côté acheteuse. Le champ prix est verrouillé pendant la promo |
| 7.9 | Remise hors bornes | Prix à −2 % ou à −95 % | Message clair, bouton éteint |
| 7.10 | Arrêter la promotion | Fiche → Arrêter la promotion | Prix d'avant rétabli, plus de prix barré |
| 7.11 | Fin automatique | Promo de 1 jour, travailleurs lancés, attendre la fin (ou modifier la date en base) | Le prix d'avant revient tout seul |
| 7.12 | **Dupliquer (V2-2)** | Fiche → Dupliquer | La copie s'ouvre : brouillon, mêmes photos et tailles, quantités à 0, prix d'avant la promo |
| 7.13 | **Créer en lot (V2-2)** | Mes articles → Créer en lot → choisir 5 photos → prix de départ → Créer 5 brouillons | File « 1 sur 5 complétés » ; chaque fiche reprend la saisie précédente (prix, catégorie, état, taille) ; « Passer » y reviendra ; Terminer |
| 7.14 | Lot, réseau coupé | Couper le réseau pendant l'envoi des photos | Photos en échec avec ↻ ; un appui les renvoie sans doublon |
| 7.15 | Présentation, délai, frais | Mes articles → Présentation / Délai / Frais de livraison | Le texte « À propos », le délai annoncé et les frais par zone se voient côté acheteuse |
| 7.16 | Commandes reçues | Mes articles → Commandes reçues | Liste ; détail ; marquer préparée, expédiée ; **bordereau** imprimable |
| 7.17 | Mes ventes | Mes articles (haut) | Chiffre sur 30 jours par origine (direct, catalogue…) |

## 8. Boutique — argent et retraits (lot R)

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 8.1 | Mon argent | Mes articles → Argent | Disponible, en attente, versé ; mouvements |
| 8.2 | Retirer | Argent → Retirer → montant ≥ 5 000 Ar | Retrait « demandé », versé sous 48 h ; frais à la charge de JP |
| 8.3 | Sous le minimum | Demander 3 000 Ar | Refus : « Le retrait minimum est de 5 000 Ar » |
| 8.4 | Deux à la fois | Demander un second retrait | Refus : un retrait est déjà en cours |
| 8.5 | Côté équipe JP | `pnpm --filter @jp/api argent retraits`, puis `payer-retrait <id> <réf>` | Le retrait passe à « versé » ; la boutique est notifiée |

## 9. Suivre une boutique (V2-3)

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 9.1 | Suivre | A : vitrine de B → Suivre | Le bouton devient « ✓ Suivi » sans changer de taille ; le compteur d'abonnées monte tout de suite |
| 9.2 | Ne plus suivre | Toucher « ✓ Suivi » | Le compteur redescend |
| 9.3 | Sans compte | Déconnecté → vitrine → Suivre | Mène à la connexion |
| 9.4 | Mes abonnements | A : Moi → Mes abonnements | La boutique, « n nouveautés cette semaine », interrupteur Promotions |
| 9.5 | Couper les promotions | Interrupteur sur « coupées » | « Promotions coupées, vous restez abonnée » ; B lance une promo → A ne reçoit pas de notification |
| 9.6 | Mes abonnées | B : Mes articles → Mes abonnées | Nombre, « +n sur 30 jours », prénoms et dates — **jamais** de courriel ni de numéro |
| 9.7 | Notification de nouveauté | B met un article en ligne pour la 1ʳᵉ fois | A reçoit « Nouveauté chez B » ; l'appui ouvre l'article. Une seule fois par 24 h |
| 9.8 | Notification de promo | B lance une promotion | A (promotions activées) reçoit « Promotion chez B » |

## 10. Le direct, sans vidéo (V2-4a)

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 10.1 | Préparer | B : Mes articles → Mes directs → Préparer un direct → titre, « Maintenant », 3 articles → Créer | Le panneau du direct s'ouvre, « À venir » |
| 10.2 | Passer en direct | Panneau → Passer en direct | « ● EN DIRECT », chrono ; A (abonnée) reçoit « B est en direct » |
| 10.3 | Bandeau d'accueil | A : Accueil | « ● En direct maintenant » avec le direct de B (relu toutes les 30 s) |
| 10.4 | Montrer un article | B : Montrer sur un article | A voit l'article à l'écran (photo, prix, promo), en 3 s au plus |
| 10.5 | Je prends en direct | A : Je prends → taille → confirmer | Réservé 10 min ; B voit « 1 en cours » et le disponible baisse |
| 10.6 | Chat | A écrit « Taille M ? », B répond | Les deux messages apparaissent chez l'un et l'autre ; celui de B porte le nom de la boutique |
| 10.7 | Numéro interdit | A écrit « appelle-moi au 034 12 345 67 » | Refus : « Pas de numéro de téléphone » |
| 10.8 | Modérer | B : appui long sur un message | Masqué pour A, grisé chez B ; un nouvel appui long le rétablit |
| 10.9 | Pause et reprise | Pause, puis Reprendre | « En pause », puis « EN DIRECT » ; le chrono ne repart pas de zéro |
| 10.10 | Deux directs | B prépare un 2ᵉ direct et le démarre | Refus : « Un autre direct tourne. Arrêtez-le d'abord. » |
| 10.11 | Terminer | Terminer → confirmer | Bilan : vendus, chiffre, durée, expirées, « Montrés, jamais pris » |
| 10.12 | Après la fin | A : Je prends sur l'écran du direct terminé | Bouton éteint ; « Ce direct est terminé » |
| 10.13 | Depuis la vitrine | A : vitrine de B → onglet Directs → toucher le direct | L'écran du direct s'ouvre |

## 11. Le fil « Abonnements » (V2-5)

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 11.1 | Fil vide | Nouveau compte → Accueil → Mes boutiques suivies | « Rien de neuf » puis **« Suggestions pour vous »**, à part |
| 11.2 | Nouveautés regroupées | A suit B ; B met 3 articles en ligne le même jour | **Une** carte « 3 nouveautés chez B · aujourd'hui » avec les vignettes |
| 11.3 | Promotion | B lance une promo | Carte « Promotion chez B » avec le prix barré |
| 11.4 | Direct en tête | B passe en direct | La carte « ● EN DIRECT » passe en premier ; l'appui ouvre le direct |
| 11.5 | Retour sur l'écran | Suivre une boutique puis revenir au fil | Le fil est relu tout seul |

## 12. Questions publiques sur une fiche (V2-6)

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 12.1 | Poser | A : fiche d'un article de B → bas de la fiche → « Posez votre question » → Envoyer | « Question envoyée » ; elle apparaît sous « Questions (1) », signée « Vous » ; B reçoit « Nouvelle question : … » |
| 12.2 | Sans compte | Déconnecté → fiche | Les questions se lisent ; « Connectez-vous pour poser une question » |
| 12.3 | Numéro refusé | Taper « appelez-moi au 034 12 345 67 » | Message rouge dès la frappe, Envoyer éteint |
| 12.4 | Autre messagerie | Taper « on continue sur WhatsApp » | « Restez sur JP… », Envoyer éteint |
| 12.5 | Sa propre fiche | B pose une question sur son article | Refus : « Pas de question sur votre propre article » |
| 12.6 | Répondre | B : Mes articles → Questions des clientes → « À répondre (1) » → réponse → Répondre | La question quitte « À répondre » ; A reçoit « B a répondu à votre question » ; la réponse est sous la question, sur la fiche |
| 12.7 | Modifier la réponse | B : Toutes → Modifier la réponse | La fiche montre la nouvelle réponse ; A n'est pas prévenue une seconde fois |
| 12.8 | Masquer | B : Masquer sur une question | Elle disparaît de la fiche ; « Rétablir » la remet |
| 12.9 | Plus de 3 | Poser 5 questions | 3 visibles ; « Voir les 5 questions » déplie ; les répondues sont en tête |

## 13. « Prévenez-moi quand ça revient » (V2-7)

Les travailleurs doivent tourner (`pnpm --filter @jp/api travailleurs`) : le retour est vérifié chaque minute.

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 13.1 | Demander | Fiche d'un article avec une taille à 0 → toucher la taille barrée (🔔) → Me prévenir | « Vous êtes la première sur la liste » |
| 13.2 | Ordre | Deux autres comptes demandent la même taille | Ils voient « 2ᵉ », puis « 3ᵉ » |
| 13.3 | Taille disponible | (API) demander sur une taille en stock | Refus : « Cette taille est disponible : prenez-la » |
| 13.4 | En proportion | B : Tailles et quantités → la taille passe de 0 à 2 | En une minute au plus, **2** comptes (les premiers) reçoivent « De retour : … » ; le 3ᵉ n'est pas prévenu |
| 13.5 | Les suivantes | Laisser les 2 pièces 30 minutes sans réservation | Le 3ᵉ compte est prévenu à son tour |
| 13.6 | Appui | Toucher la notification | La fiche s'ouvre, la taille est disponible |
| 13.7 | Mes alertes | Moi → Mes alertes de retour | La taille, « En attente » ou « Revenue — disponible » ; « Ne plus me prévenir » la retire |
| 13.8 | Article masqué | B masque l'article, puis réassort | Personne n'est prévenu tant qu'il est masqué |

## 14. Partager vers WhatsApp et Facebook (V2-8)

En local, mettez l'adresse ngrok dans `JP_URL_PARTAGE` (`.env`) : WhatsApp doit pouvoir lire l'aperçu.

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 14.1 | Feuille de partage | Fiche → « ↗ Partager » | La carte « Ce que la personne verra » (photo, « Robe — 50 000 Ar », boutique), puis WhatsApp, Messenger, Facebook, Autres |
| 14.2 | WhatsApp | Toucher WhatsApp → choisir un contact → envoyer | Le message porte le titre et un lien court `…/p/xxxxxxxx` ; WhatsApp affiche l'aperçu (photo, titre) |
| 14.3 | Ouvrir le lien | Le destinataire ouvre le lien sur son téléphone | Une page avec la photo et « Ouvrir dans JP » ; avec l'app installée, le bouton ouvre la fiche |
| 14.4 | Vitrine et direct | Vitrine → ↗ ; direct → « ↗ Partager » | Même feuille ; pour un direct en cours, « Miora est en direct — … » |
| 14.5 | Facebook | Toucher Facebook | La page de partage Facebook s'ouvre avec le lien |
| 14.6 | Article retiré | Partager, puis supprimer l'article, puis ouvrir le lien | Page « Ce n'est plus disponible », pas d'erreur |
| 14.7 | Hors ligne | Couper le réseau → Partager → Autres | Le lien long (`…/a/…`) part quand même |
| 14.8 | Ouvertures | (base) `share_link.clicks` après deux ouvertures depuis un navigateur | `clicks = 2` ; l'aperçu lu par WhatsApp ne compte pas |

## 15. Parrainage (V2-9)

Il faut trois comptes : A (la marraine), F (son amie) et B (une boutique qui encaisse). Pour le parrainage boutique, A doit aussi avoir une boutique.

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 15.1 | Mon code | A : Moi → Parrainage | « Inviter une amie », le code `JP XXX XXX`, les règles (10 %, max 10 000 Ar, bon de 5 000 Ar, 90 jours) |
| 15.2 | Partager | A : « Partager mon code » → WhatsApp | Le message porte le code et « 10 % sur ta première commande » |
| 15.3 | J'ai un code | F (aucune commande) : Moi → Parrainage → « J'ai un code », taper le code en minuscules avec des espaces | Accepté ; « Vous avez été invitée par une amie » et le bandeau de réduction |
| 15.4 | Refus | F retape un code ; A tape son propre code ; un code inventé | « Déjà parrainée » ; « votre propre code » ; « introuvable » |
| 15.5 | Réduction | F commande 2 articles à 25 000 Ar chez B | Récapitulatif : « Réduction parrainage − 5 000 Ar » ; total 48 000 Ar (avec 3 000 de livraison) |
| 15.6 | Article en promotion | F commande un article déjà à −20 % | Pas de réduction en plus sur cette ligne : la meilleure des deux, jamais l'addition |
| 15.7 | Plafond | F commande 4 articles à 40 000 Ar | Réduction plafonnée à 10 000 Ar |
| 15.8 | Bon de la marraine | F paie ; B expédie ; F touche « J'ai reçu » | A reçoit la notification « Bon de 5 000 Ar » ; Moi → Parrainage → Mes bons : « Disponible » |
| 15.9 | Utiliser le bon | A commande pour 20 000 Ar ou plus | « Bon de parrainage − 5 000 Ar » ; le bon passe « Sur une commande à payer », puis « Utilisé » après paiement |
| 15.10 | Bon rendu | A annule la commande avant de payer | Le bon redevient « Disponible » |
| 15.11 | Minimum | A commande pour moins de 10 000 Ar | Le bon ne s'applique pas |
| 15.12 | Annulation payée | F annule une commande payée avec réduction | Remboursée ; la réduction redevient disponible pour sa prochaine commande |
| 15.13 | Parrainage boutique | Boutique C : Moi → Parrainage → code boutique de A ; C fait sa première vente payée | A est prévenue ; « Commission réduite jusqu'au … » (30 jours) ; ses nouvelles commandes à 4 % au lieu de 8 % |
| 15.14 | La boutique touche tout | (base) le grand livre d'une commande avec réduction | La boutique est créditée du prix plein moins la commission ; JP inscrit la réduction au débit (`remise_parrainage`) |

Les montants se règlent sans déploiement dans les paramètres d'exploitation (`parrainage_*`).

## 16. Promotion boutique (V2-10)

Il faut une boutique B avec trois articles en ligne (50 000, 25 000 et 4 000 Ar), une acheteuse A qui suit B, et la livraison de B à 3 000 Ar.

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 16.1 | Entrée | B : Mes articles → Promotions | « Mes promotions », vide la première fois, et « Nouvelle promotion » |
| 16.2 | Le net (R-U10) | Nouvelle promotion → Pourcentage, 20 | Sous le formulaire : « Robe … : 50 000 Ar → 40 000 Ar, commission 3 200 Ar. Vous recevez 36 800 Ar. » et la règle « une seule remise par article » |
| 16.3 | Prix trop bas | Montant, 5 000 | « 1 article trop bon marché pour cette remise : inchangé » (celui à 4 000 Ar) |
| 16.4 | Remise forte (R-U12) | Pourcentage, 60 | Le bouton reste éteint jusqu'à « Je confirme une remise de plus de 50 % » |
| 16.5 | Lancer | Pourcentage 20, Maintenant, 7 jours, toute la boutique, prévenir activé → Lancer | La promotion « En cours » ; partout (vitrine, fiche, recherche, panier) l'article à 50 000 Ar affiche 40 000 Ar et le prix barré |
| 16.6 | Abonnées (F7.23) | A : regarder ses notifications | « Miora : −20 % », « Jusqu'au … » ; un appui ouvre la vitrine, qui annonce « −20 % · toute la boutique · jusqu'au … » |
| 16.7 | Une par jour | B lance une seconde promotion le même jour | A ne reçoit pas de seconde notification de B |
| 16.8 | Regroupement (R-U4) | A suit 5 boutiques, toutes lancent une promotion le même jour | A reçoit 3 notifications, puis une seule « 5 boutiques suivies en promotion » |
| 16.9 | Non-cumul (F7.26) | Avant de lancer, mettre un article à −50 % pour 20 jours (fiche → Promotion) | Cet article garde son −50 % ; l'aperçu le compte dans « gardent une promotion plus avantageuse » |
| 16.10 | Commande | A commande l'article en promotion et paie | Le prix payé est le prix promotionnel ; dans Promotions, « 1 commande · 40 000 Ar » |
| 16.11 | Arrêter (R-U11) | Promotions → Arrêter | « Terminée » ; les prix d'avant reviennent tout de suite |
| 16.12 | Programmée (F7.8) | Nouvelle promotion → Début « Demain 8 h » → Programmer | « Programmée » ; aucun prix ne change avant demain 8 h, puis la promotion démarre seule et A est prévenue une fois |
| 16.13 | Livraison offerte | Nouvelle promotion → Livraison offerte, dès 30 000 → Lancer | Panier de 25 000 Ar : « Plus que 5 000 Ar pour la livraison offerte » ; à 50 000 Ar : « Livraison offerte − 3 000 Ar », total 50 000 Ar |
| 16.14 | Commande livrée offerte | A commande ce panier de 50 000 Ar | La commande affiche « Livraison offerte − 3 000 » ; (base) la boutique est créditée de 50 000 − commission |
| 16.15 | Plafond | Lancer 11 promotions | La 11ᵉ est refusée : « Dix promotions au plus à la fois » |
| 16.16 | Sélection | Nouvelle promotion → « une sélection » → cocher un article | Seul cet article change de prix |

## 17. Rang client et paliers (V2-11)

Il faut une boutique B et au moins 6 acheteuses. « Confirmée » veut dire : payée, expédiée, puis « J'ai reçu ».

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 17.1 | Entrée | B : Mes articles → Mes clientes | La liste, et la phrase « Le rang compte les achats confirmés des 12 derniers mois… » |
| 17.2 | Démarrage (R-R6) | Avec 1 à 4 clientes confirmées | Message « Les paliers s'activeront à partir de 5 clientes » ; aucune cliente n'a de palier ; pas de tri ni de filtre |
| 17.3 | Confirmées seulement (R-R2) | Une acheteuse paie mais ne confirme pas | Elle n'apparaît pas dans la liste |
| 17.4 | Classement | 5 clientes ou plus, dont une à 3 commandes | Elle est en tête, avec « Argent » ; les autres « Bronze » |
| 17.5 | Montée annoncée | L'acheteuse confirme sa 3ᵉ commande | Notification « Cliente Argent chez … ! » |
| 17.6 | Vitrine (F7.19) | L'acheteuse ouvre la vitrine de B | « Vous êtes cliente Argent chez … », « Encore 3 commande(s) ou 200 000 Ar pour devenir Or » |
| 17.7 | Filtres | Mes clientes → « Meilleures du mois », un palier, « Inactives depuis 3 mois » | La liste suit le filtre |
| 17.8 | Fiche | Toucher une cliente | Ses commandes chez B, ses tailles, ses articles préférés, « Garde son palier jusqu'au … » |
| 17.9 | Note privée | Écrire une note → Enregistrer | « Note enregistrée » ; la cliente ne la voit nulle part |
| 17.10 | Annulation | L'acheteuse annule une commande payée | Son score baisse de 20 points |
| 17.11 | Par boutique (R-R1) | Elle achète aussi chez une boutique C | Chez B, rien de ce qu'elle dépense chez C ne compte |
| 17.12 | Paliers (F7.6) | Mes clientes → Mes paliers → renommer « Or » en « Fidèle », seuil 4 commandes → Enregistrer | « Paliers enregistrés » ; les clientes sont reclassées tout de suite |
| 17.13 | Ordre incohérent | Mettre 2 commandes à « Fidèle » (moins qu'Argent) | Bouton éteint : « Chaque palier doit demander plus que le précédent » |
| 17.14 | Désactiver (R-R4) | Désactiver les paliers | La liste reste, sans palier ; la vitrine n'affiche plus de palier |
| 17.15 | Échéance (R-R10) | (base) Vieillir les achats d'une cliente à 11 mois, puis lancer la tâche de nuit | Notification « Votre palier … se termine » une seule fois ; après 12 mois, le palier baisse |

## 18. Offres de palier et codes personnels (V2-12)

Il faut la boutique B de la section 17 (5 clientes ou plus, paliers actifs), une cliente « Argent » (3 commandes confirmées), une cliente « Bronze », et un compte sans commande.

| # | Fonctionnalité | Étapes | Résultat attendu |
|---|---|---|---|
| 18.1 | Offre de palier | B : Promotions → Nouvelle promotion → −20 %, « Pour : Clientes Argent et plus » → Lancer | « En cours · réservée aux clientes Argent et plus » ; dans Mes articles, les prix ne changent pas |
| 18.2 | Prévenues (F7.24) | Regarder les notifications | La cliente Argent : « Réservé aux clientes Argent de … » ; la cliente Bronze : rien |
| 18.3 | Fiche, éligible | Argent ouvre la fiche d'un article à 50 000 Ar | « Votre prix cliente Argent : 40 000 Ar » |
| 18.4 | Fiche, grisée | Bronze, puis le compte sans commande, ouvrent la même fiche | « Clientes Argent : 40 000 Ar », grisé ; la vitrine dit « Réservée aux clientes Argent : −20 % » |
| 18.5 | Panier et commande | Argent réserve l'article, ouvre le panier, commande | « Offre clientes Argent − 10 000 Ar » ; la commande affiche « Offre clientes fidèles − 10 000 » ; total 43 000 Ar (3 000 de livraison) |
| 18.6 | Qui paie | (base) le grand livre après paiement | La boutique reçoit 43 000 − commission ; aucune ligne `remise_parrainage` |
| 18.7 | Palier perdu (R-U5) | Argent met l'article au panier, B désactive les paliers, Argent commande | La commande passe, sans l'offre, au prix normal |
| 18.8 | Pas pour la livraison | Nouvelle promotion → Livraison offerte avec un palier | Bouton éteint : « La livraison offerte vaut pour tout le monde » |
| 18.9 | Envoyer un code (F7.9) | B : Mes clientes → une cliente → Envoyer un code, 5 000 Ar, 30 jours | « Code JC… envoyé » ; la cliente reçoit « … vous offre 5 000 Ar » avec le code |
| 18.10 | Code en vitrine | La cliente ouvre la vitrine de B | « Votre code JC… : 5 000 Ar, jusqu'au … — déduit tout seul » |
| 18.11 | Posé tout seul | La cliente commande chez B | « Votre code − 5 000 Ar » au panier et « Code personnel − 5 000 » sur la commande ; dans la fiche cliente : « Sur une commande à payer » |
| 18.12 | Rendu (R-U6) | Elle annule cette commande avant de payer | Le code redevient « Disponible » et se pose sur la commande suivante |
| 18.13 | Jamais gratuit | Code de 10 000 Ar sur une barrette à 3 000 Ar | Le code s'arrête à 2 900 Ar : 100 Ar restent à payer |
| 18.14 | Seulement mes clientes | (API) envoyer un code à quelqu'un qui n'a jamais commandé chez B | Refusé (introuvable) |

## 19. Interface et confort

| # | Vérification | Résultat attendu |
|---|---|---|
| 19.1 | Tous les écrans, en malgache | Aucun texte coupé ni qui déborde |
| 19.2 | Boutons et liens | Tous se touchent facilement au pouce (pas de cible minuscule) |
| 19.3 | Lecteur d'écran (TalkBack) | Boutons, prix, prix barrés et états sont annoncés |
| 19.4 | Réseau lent (3G) | Les écrans affichent « Chargement… », puis le contenu ; rien de bloqué |

Le détail des corrections d'interface faites par l'agent UI/UX est dans `docs/design/REVUE-UX-V2.md`.
