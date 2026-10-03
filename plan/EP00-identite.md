# EP00 — Compte, identité et vérification

> 16 fonctionnalités · vague 1 · **le premier domaine à construire** : tout le reste en dépend.
> Socle supposé connu : [PLAN_SOCLE.md](PLAN_SOCLE.md). Module back-end : `identite`.

**Ce qui change dans cette épique** — l'adresse électronique remplace le numéro de téléphone comme identifiant *(R-C1)*. Le SMS n'est plus dépensé qu'au code de retrait d'un colis. Conséquence structurelle : le compte survit à un changement de carte SIM, qui était la première cause de perte de compte.

| ID | Fonctionnalité | Phase | Prio | Détail |
|---|---|---|---|---|
| F0.1 ★ | Inscription et connexion par email + code OTP | P1 | M | complet |
| F0.2 | Connexion, session longue, multi-appareil | P1 | M | complet |
| F0.3 ★ | Récupération de compte | P1 | S | complet |
| ~~F0.4~~ | ~~Bascule de rôle~~ ❌ **supprimée** *(`DP-02`)* — un compte a un type, et un seul, choisi à l'inscription | — | — | — |
| F0.5 | Profil acheteur | P1 | S | moyen |
| F0.6 | Vérification boutique (KYC) | P1 | M | complet |
| F0.7 | Badge boutique vérifiée | P1 | M | complet |
| F0.8 | Choix de la langue mg / fr | P1 | S | moyen |
| F0.9 | Mode économie de données | P1 | S | moyen |
| F0.10 | Consultation en invité | P1 | S | moyen |
| F0.11 | Suppression et désactivation de compte | P1 | M | complet |
| F0.12 | Blocage d'un utilisateur | P2 | C | cadre |
| F0.13 ★ | Connexion Google (OAuth) | P1 | S | complet |
| F0.14 ★ | Débit, renvoi, anti-énumération | P1 | M | complet |
| F0.15 ★ | Changement d'adresse email | P1 | S | complet |
| F0.16 ★ | Téléphone en contact de livraison | P1 | S | complet |

---

## F0.1 — Inscription et connexion par email + code OTP ★

`P1 · M · complet` — **Dépend de** S3, S4, S8 · **Bloque** tout le produit · **Règles** R-C1 à R-C10 · **Stories** US-AUTH-01, US-AUTH-02

### 1. Conception

**Fonctionnel.** Parcours unique et indifférencié : la même saisie crée le compte ou ouvre le compte existant *(R-C4)*. L'utilisateur saisit son adresse, reçoit un code à 6 chiffres valable 10 minutes, le saisit, choisit un prénom **et un mot de passe**, arrive sur le fil.

**Le mot de passe est exigé en plus de l'OTP.** L'OTP prouve l'accès à la boîte courriel à un instant donné ; il ne survit pas à la perte de cette boîte, et il coûte un aller-retour réseau à chaque connexion — sur un réseau lent, c'est la marche la plus haute du parcours. Le mot de passe donne une seconde voie d'entrée, et une entrée immédiate.

La colonne `utilisateur.mot_de_passe_empreinte` reste **nullable** : un compte ouvert par Google n'en a jamais choisi. L'exigence tient à l'inscription, pas dans le type de la colonne.

**Facultatif à l'inscription** — le genre et les trois types de vêtements préférés sont demandés en une question qu'on peut sauter. Sauter et répondre « aucune » sont deux faits différents, et seul le second crée une ligne `profil_acheteur`.

- **A** : adresse → code → prénom → fil. Le quiz de style *(F17.9)* est proposé et **passable**.
- **V** : même parcours, puis « Vous voulez vendre ? » → `F0.6`.
- **AN** : parcourt sans compte *(F0.10)* ; l'inscription est déclenchée au « Je prends », **réservation déjà posée** *(US-VENTE-08)*.

**Technique.** Trois invariants portent toute la sécurité de l'authentification :

1. **Un seul code actif par adresse.** L'émission invalide le précédent, dans la même transaction *(R-C6)*. Sans cette règle, deux codes en vol créent une fenêtre exploitable.
2. **Le code est haché** (Argon2id ou bcrypt), jamais stocké en clair *(R-C6)*. Une fuite de la table `code_otp` ne doit pas être une fuite de comptes.
3. **La réponse est indiscernable** selon que le compte existe ou non — message, code HTTP **et temps de réponse** *(R-C9)*. Voir F0.14, qui porte cette exigence.

**Hors périmètre** : magic link cliquable (un lien dans un courriel ouvre le mauvais navigateur et casse la session sur Android d'entrée de gamme), authentification à deux facteurs.

**Décision — pourquoi un code à saisir et non un lien à cliquer.** Le lien paraît plus simple. Sur le terrain il l'est moins : il ouvre le navigateur par défaut, pas l'application, et le retour vers l'app dépend de liens profonds qui échouent silencieusement sur les surcouches constructeur. Le code à 6 chiffres se copie-colle et fonctionne partout.

### 2. Structure de code

```
apps/api/src/modules/identite/
├─ routes.ts                POST /auth/otp · POST /auth/otp/verifier
├─ service.ts               demanderCode() · verifierCode() · creerOuOuvrirCompte()
├─ repository.ts            accès utilisateur, code_otp, identite_externe
├─ otp.ts                   génération, hachage, comparaison à temps constant
├─ erreurs.ts               OTP_EXPIRE · OTP_INVALIDE · OTP_DEBIT_DEPASSE
└─ service.test.ts

apps/api/src/plateforme/
├─ session.ts               émission et vérification du jeton, session longue (F0.2)
└─ debit.ts                 limitation partagée (F0.14)

packages/contracts/src/auth.ts        schémas Zod : DemandeCode, VerificationCode
apps/mobile/src/features/auth/
├─ ecrans/EcranAccueil.tsx            adresse + « Continuer avec Google »
├─ ecrans/EcranCodeOtp.tsx            6 cases, collage automatique, renvoi
├─ ecrans/EcranPrenom.tsx
├─ hooks/useDemandeCode.ts · hooks/useVerificationCode.ts
└─ api/authApi.ts
apps/mobile/src/noyau/session.ts      stockage sécurisé du jeton, rafraîchissement
```

### 3. Base de données

Migration `..._f0_1_auth_email_otp` :

```prisma
model Utilisateur {
  id                 String    @id @default(uuid())
  email              String    @unique
  emailVerifieLe     DateTime?
  telephone          String?              // plus unique, plus obligatoire (R-C15)
  telephoneVerifieLe DateTime?
  prenom             String?
  photoUrl           String?
  langue             Langue    @default(mg)
  dateNaissance      DateTime?
  statut             StatutUtilisateur @default(actif)
  creeLe             DateTime  @default(now())
  derniereConnexionLe DateTime?
}

model CodeOtp {
  id            String    @id @default(uuid())
  email         String
  codeEmpreinte String
  tentatives    Int       @default(0)
  expireLe      DateTime
  consommeLe    DateTime?
  adresseIp     String?
  creeLe        DateTime  @default(now())
  @@index([email, expireLe])
}
```

**Migration depuis le schéma initial** : `telephone` perd son `UNIQUE NOT NULL`, `email` en gagne un. Si des comptes existent déjà en recette, prévoir une étape de collecte d'adresse avant de rendre `email` obligatoire — en développement, la base est recréée.

**Purge** : les `code_otp` consommés ou expirés depuis plus de 24 h sont supprimés par une tâche quotidienne. Cette table grossit vite et ne sert à rien passé le délai.

### 4. Design

> **Écart constaté le 06/09/2026, à trancher.** La version WEB de ces écrans a
> été livrée (`apps/web/src/features/identite`) d'après une maquette qui
> contredit cette section sur trois points : **pas de bouton « Continuer avec
> Google »**, pas de séparateur « ou », et pas de lien « J'ai perdu l'accès à
> mon email » — aucune route n'implémente d'ailleurs `ConnexionExterneSchema`.
> Ce qui a été retenu d'ici : la vérification automatique à la sixième saisie,
> le lien « Modifier », et la phrase d'aide du prénom. Le bouton de validation
> est conservé en repli, contrairement au « sans bouton » écrit plus bas : au
> clavier, il faut pouvoir valider soi-même.
>
> Noter aussi que le §5 ci-dessous cite `POST /auth/otp` et
> `/auth/otp/verifier` : les routes réellement implémentées sont
> `POST /identite/otp/emettre` et `/identite/otp/verifier`.

Trois écrans, quatre états chacun.

- **Accueil** — logo, une phrase de proposition de valeur, **« Continuer avec Google » d'abord** (un appui, pas d'attente de courriel), séparateur « ou », champ email, bouton pleine largeur « Continuer ». Lien discret « J'ai perdu l'accès à mon email » *(F0.3)*.
- **Code** — 6 cases, clavier numérique ouvert d'emblée, adresse rappelée avec un lien « Modifier », décompte puis bouton « Renvoyer le code ». Vérification automatique à la sixième saisie, **sans bouton**.
- **Prénom** — un champ, une phrase expliquant qu'il sera visible des boutiques.

**États** : chargement (bouton en attente, non re-appuyable), erreur (message sous le champ, code conservé), hors ligne (bandeau, bouton inactif avec explication), vide (sans objet ici).

**Prompt Stitch** — préambule commun de [PLAN_SOCLE §8](PLAN_SOCLE.md), puis :

```
Screen 1 — "Bienvenue sur JP" (sign in / sign up, single unified screen).
Vertical order: app logo; one-line tagline "Achetez en confiance, partout à
Madagascar"; a full-width white button with the Google logo labelled
"Continuer avec Google"; a thin "ou" divider; an email text field labelled
"Votre adresse email" with placeholder "hanta@gmail.com"; a full-width primary
button "Continuer"; a small centered text link "J'ai perdu l'accès à mon email".
No password field anywhere.

Screen 2 — "Entrez votre code".
Vertical order: back arrow; title "Entrez votre code"; a subtitle "Nous avons
envoyé un code à 6 chiffres à hanta@gmail.com" with an inline "Modifier" link;
six separate square digit boxes, the first one focused; a centered muted
countdown "Renvoyer le code dans 0:24" that becomes an active text link
"Renvoyer le code"; a small text link "Vérifiez vos spams".
No submit button — verification happens on the sixth digit.

Screen 3 — "Comment vous appelez-vous ?".
Vertical order: title; a single text field labelled "Prénom" placeholder "Hanta";
a small helper line "Les boutiques verront ce prénom sur vos commandes";
full-width primary button "Continuer".

Also produce: Screen 2 with a red error state under the boxes reading
"Code incorrect — il vous reste 3 essais", digits still visible.
```

### 5. Backend

| Route | Corps | Réponses |
|---|---|---|
| `POST /auth/otp` | `{ email }` | `200 { delaiRenvoiS }` — **toujours 200** *(R-C9)* · `429 OTP_DEBIT_DEPASSE` avec `retryAfter` |
| `POST /auth/otp/verifier` | `{ email, code }` | `200 { jeton, utilisateur, estNouveau }` · `400 OTP_INVALIDE { essaisRestants }` · `410 OTP_EXPIRE` |

**Logique de `demanderCode`** — une transaction : vérifier le débit *(F0.14)* → invalider tout code actif de cette adresse → générer 6 chiffres par générateur cryptographique → hacher → insérer avec `expireLe = maintenant + otp_ttl_s` → publier un travail d'envoi de courriel. **L'envoi est asynchrone** : la réponse HTTP ne doit pas attendre le fournisseur de courriel, sinon le temps de réponse trahit l'existence du compte et la latence devient inacceptable en réseau lent.

**Logique de `verifierCode`** — transaction avec verrou sur la ligne : rejeter si consommé, expiré ou `tentatives >= max` → comparer **à temps constant** → sur échec, incrémenter `tentatives` et invalider au seuil → sur succès, marquer `consommeLe`, créer le compte si l'adresse est inconnue, émettre le jeton, émettre `identite.compte_cree` si nouveau.

**Tests**
- Code correct → session ; adresse inconnue → compte créé ; adresse connue → **aucun doublon**.
- Code expiré, code déjà consommé, 6e tentative → refus avec le bon code d'erreur.
- Émission d'un second code → le premier ne fonctionne plus.
- **Réponses indiscernables** : compte existant contre inexistant, corps identique **et écart de temps sous le seuil** *(R-C9)* — test statistique sur 100 appels, pas une seule mesure.
- La table ne contient jamais le code en clair : assertion sur `codeEmpreinte`.

### 6. Frontend

- `useDemandeCode` — mutation, décompte de renvoi persisté (survit à une mise en arrière-plan), désactivation du bouton pendant l'appel.
- `EcranCodeOtp` — 6 champs contrôlés, `Clipboard` lu au retour au premier plan pour proposer le collage, soumission automatique au sixième chiffre, **conservation des chiffres saisis en cas d'erreur réseau** *(US-AUTH-02 CA4)*.
- `session.ts` — jeton dans `expo-secure-store`, jamais dans `AsyncStorage`. Session longue *(F0.2)*.
- Hors ligne : le bouton « Continuer » affiche « Connexion indisponible » et n'envoie rien plutôt que d'échouer après 30 s d'attente.
- i18n : tous les libellés dans `packages/i18n`, mg et fr, **le malgache étant 30 % plus long** — vérifier qu'aucun bouton ne tronque.

**Tests** : Maestro sur inscription complète et sur reconnexion ; test unitaire sur le collage automatique et sur la conservation des chiffres après erreur.

```issues
feature: F0.1
titre: Inscription et connexion par email + code OTP
epic: "00"
phase: P1
prio: M
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: []
```

---

## F0.14 — Renvoi de code, limitation de débit, anti-énumération ★

`P1 · M · complet` — **Dépend de** F0.1 · **Règles** R-C7 à R-C10 · **Stories** US-AUTH-03, US-AUTH-04

### 1. Conception

Deux préoccupations distinctes, réunies ici parce qu'elles partagent la même implémentation.

**Le débit** protège le budget d'envoi de courriels et l'utilisateur contre lui-même : 1 code par adresse toutes les 60 s, 5 par heure, 10 par jour ; 5 tentatives de saisie par code *(R-C7)*. Tout refus affiche **le délai restant en clair** *(R-C8)* — un blocage muet est vécu comme une panne et fait désinstaller.

**L'anti-énumération** protège les utilisatrices : l'écran de connexion ne doit pas permettre de dresser la liste des comptes. Trois fuites possibles, à fermer toutes les trois :
- le **message** (« ce compte n'existe pas ») — évité par le parcours indifférencié ;
- le **code HTTP** — toujours 200 sur `/auth/otp` ;
- le **temps de réponse** — le plus subtil : si le compte existe, on écrit une ligne et on envoie un courriel ; sinon on ne fait rien et on répond plus vite. **C'est la fuite réelle**, et c'est pourquoi l'envoi est asynchrone et le chemin d'exécution identique dans les deux cas.

**Décision.** Une adresse inconnue **crée le compte** à la vérification du code, pas à la demande. La demande écrit donc une ligne `code_otp` dans les deux cas : même travail, même durée, aucune fuite.

### 2. Structure de code

```
apps/api/src/plateforme/debit.ts          fenêtre glissante Redis, réutilisable
apps/api/src/plateforme/debit.test.ts
apps/api/src/modules/identite/service.ts  application des trois compteurs
apps/api/src/modules/exploitation/        file « anomalies d'authentification »
apps/admin/src/pages/anomalies/           tableau de bord interne (lecture seule, DP-05)
```

### 3. Base de données

Aucune table nouvelle. Les compteurs sont dans **Redis** (`otp:min:<email>`, `otp:heure:<email>`, `otp:jour:<email>`, `otp:ip:<ip>`), expirés naturellement par TTL. `code_otp.tentatives` porte le compteur de saisie, en base parce qu'il est transactionnel avec la vérification.

Paramètres dans `parametre` *(R-O1)* : `otp_ttl_s`, `otp_max_par_minute`, `otp_max_par_heure`, `otp_max_par_jour`, `otp_max_tentatives`, `otp_max_par_ip_10min`.

**Redis n'est pas autorité ici non plus** : sa perte rouvre le débit, ce qui est un incident acceptable (on renvoie quelques courriels de trop). La perte du compteur de *tentatives*, elle, ne serait pas acceptable — c'est pour cela qu'il est en base.

### 4. Design

Pas d'écran propre : des états de l'écran de code *(F0.1)*.

- Décompte « Renvoyer le code dans 0:24 », puis lien actif.
- Après 2 renvois : bandeau d'aide « Vérifiez vos spams » + lien « Utiliser une autre adresse ».
- Débit dépassé : message d'attente chiffré, bouton inactif, **jamais** un message d'erreur rouge — ce n'est pas une faute de l'utilisatrice.
- Back-office : table des adresses en anomalie (demandes, IP distinctes, échecs), triable, avec action de blocage temporaire.

**Prompt Stitch** — préambule commun, puis :

```
Screen — "Entrez votre code", rate-limited state (variant of the OTP screen).
Vertical order: back arrow; title "Entrez votre code"; six digit boxes, empty
and dimmed; a neutral (not red) information card with a clock icon reading
"Trop de demandes — réessayez dans 4 minutes"; below it a muted helper block
titled "Vous ne recevez rien ?" with two bullet lines "Vérifiez vos courriers
indésirables" and "L'adresse est peut-être mal écrite"; a secondary text link
"Utiliser une autre adresse". The primary button is present but disabled.
The tone is helpful, not accusatory — this is not the user's fault.
```

### 5. Backend

`plateforme/debit.ts` expose `consommer(cle, limite, fenetreS)` → `{ autorise, resteS }`, en fenêtre glissante (`ZADD` + `ZREMRANGEBYSCORE` + `ZCARD` dans un script Lua, donc atomique).

Appliqué à `POST /auth/otp` dans l'ordre : IP → jour → heure → minute. Le refus le plus large d'abord, pour ne pas révéler par la granularité du refus qu'une adresse est connue.

**Tests**
- 2 demandes en 30 s → la seconde refusée avec `resteS` correct.
- 6 demandes en 1 h → refus ; après la fenêtre → autorisation.
- 5 codes faux → invalidation ; un nouveau code fonctionne.
- 51 demandes depuis une IP en 10 min → refus par IP, anomalie visible au tableau de bord *(`F11.7`)*.
- **Écart de temps** entre adresse connue et inconnue sous le seuil, sur 100 appels *(R-C9)*.
- Aucune adresse en clair dans les journaux *(R-C10)* : assertion sur la sortie du journaliseur.

### 6. Frontend

Décompte persisté (`AsyncStorage`, comparaison d'horodatage) : quitter l'application ne remet pas le compteur à zéro. En cas de `429`, `retryAfter` alimente le même décompte. Aucun renvoi automatique — jamais.

```issues
feature: F0.14
titre: Renvoi de code, limitation de débit, anti-énumération
epic: "00"
phase: P1
prio: M
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F0.1]
```

---

## F0.13 — Connexion Google (OAuth) ★

`P1 · S · complet` — **Dépend de** F0.1 · **Règles** R-C11, R-C12 · **Story** US-AUTH-05

### 1. Conception

Un appui, aucune attente de courriel. Sur un réseau lent, c'est le chemin d'inscription le plus fiable — d'où sa position **au-dessus** du champ email.

**Deux règles portent tout le risque :**
- L'adresse Google n'est acceptée que si le fournisseur la déclare **vérifiée** *(R-C11)*. Sinon n'importe qui créant un compte Google avec l'adresse d'autrui prendrait son compte JP.
- Si l'adresse correspond à un compte existant, **rattachement** au même compte, jamais création d'un doublon *(R-C12)*. Un doublon coupe l'utilisatrice de son historique, de sa cagnotte et de ses commandes en cours : c'est le pire défaut possible sur ce parcours.

**Technique.** Vérification du jeton d'identité **côté serveur** (signature, `aud`, `iss`, `exp`) ; le client ne fait que transporter. Aucune confiance accordée à un profil décodé côté application.

### 2. Structure de code

```
apps/api/src/modules/identite/
├─ routes.ts        + POST /auth/google
├─ google.ts        vérification du jeton d'identité, cache des clés publiques
└─ service.ts       + rattacherOuCreerParFournisseur()
apps/mobile/src/features/auth/hooks/useConnexionGoogle.ts
apps/mobile/src/features/auth/composants/BoutonGoogle.tsx
apps/mobile/src/features/reglages/ecrans/EcranMethodesConnexion.tsx
```

### 3. Base de données

Migration `..._f0_13_identite_externe` : table `IdentiteExterne` (`utilisateurId`, `fournisseur`, `sujetExterne`, `emailVerifie`, unique sur `(fournisseur, sujetExterne)`).

**Le `sujetExterne` est l'identifiant stable, pas l'adresse.** Une adresse Google peut changer ; le sujet non. Rattacher sur l'adresse seule casserait le lien au premier changement.

### 4. Design

Bouton Google en tête de l'écran d'accueil : fond blanc, bordure, logo, libellé « Continuer avec Google ». Écran de réglages « Méthodes de connexion » listant les méthodes actives avec possibilité d'en ajouter une.

**Prompt Stitch** — préambule commun, puis :

```
Screen — "Méthodes de connexion" (settings sub-screen).
Vertical order: back arrow and title "Méthodes de connexion"; a section label
"Actives"; a card row with a mail icon, primary text "hanta@gmail.com",
secondary text "Code par email", and a right-aligned green check; a second card
row with the Google logo, primary text "Google", secondary text "Connecté",
right-aligned green check; a section label "Ajouter"; a dashed-border row with a
plus icon reading "Ajouter une méthode de connexion"; at the bottom a muted
explanatory line "Plusieurs méthodes rendent votre compte plus facile à
récupérer." No password option anywhere.
```

### 5. Backend

`POST /auth/google` `{ jetonIdentite }` → 200 `{ jeton, utilisateur, estNouveau }` · 401 `GOOGLE_JETON_INVALIDE` · 409 `EMAIL_NON_VERIFIE_PAR_FOURNISSEUR`.

Algorithme, dans une transaction : vérifier le jeton → refuser si `email_verified` faux → chercher `identite_externe` par `(google, sub)` → si trouvé, ouvrir la session → sinon chercher `utilisateur` par email → si trouvé, **créer le rattachement** → sinon créer le compte et le rattachement.

**Tests** : jeton valide nouveau → compte créé ; jeton valide dont l'adresse existe → **rattachement, un seul utilisateur en base** ; `email_verified` faux → refus ; jeton expiré, mauvaise audience, signature invalide → refus ; deux appels concurrents avec le même jeton → un seul compte (unicité en base comme dernier filet).

### 6. Frontend

`expo-auth-session` ou le module Google natif. Annulation du sélecteur → retour à l'accueil **sans erreur bloquante** *(US-AUTH-05 CA4)*. Le jeton d'identité n'est jamais journalisé.

```issues
feature: F0.13
titre: Connexion Google (OAuth)
epic: "00"
phase: P1
prio: S
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F0.1]
```

---

## F0.15 — Changement d'adresse email avec double vérification ★

`P1 · S · complet` — **Dépend de** F0.1 · **Règles** R-C13 · **Story** US-AUTH-06

### 1. Conception

**C'est un parcours de sécurité, pas un réglage.** ⚠️ **Le raisonnement d'origine reposait sur le portefeuille, supprimé** *(`DP-07`)* — mais **le risque augmente** : le compte porte désormais `boutique.msisdn_mobile_money`, **la destination de tous les encaissements**. Prendre le contrôle du compte, c'est détourner les ventes futures. Ancienne rédaction : le compte porte un portefeuille : quiconque change l'adresse prend le contrôle des retraits. D'où la double vérification — code à l'ancienne adresse (autorisation), puis code à la nouvelle (vérification) — l'information de l'ancienne adresse, et l'inscription au journal d'audit.

**Cas d'échec dimensionnant** : l'utilisatrice **n'a plus accès** à l'ancienne adresse. C'est fréquent, et c'est précisément pourquoi elle veut changer. Le parcours doit alors basculer vers `F0.3`, la récupération assistée — jamais laisser l'utilisatrice dans une impasse.

**Décision.** ⚠️ **À reformuler** *(`DP-07`)* : il n'y a plus de solde. Ce que le changement d'adresse doit protéger est **le numéro mobile money de destination** — un changement d'adresse suivi d'un changement de `msisdn` est le scénario d'attaque à bloquer. Ancienne rédaction : le changement d'adresse d'un compte portant un solde disponible **ne gèle pas** les retraits (ce serait punir un usage légitime), mais il est notifié, journalisé, et remonte dans la file d'anomalies du back-office. Le gel, lui, est réservé à la récupération assistée *(R-C14)*, où l'identité n'est pas prouvée.

### 2. Structure de code

```
apps/api/src/modules/identite/
├─ routes.ts            + POST /auth/email/changement · .../confirmer
├─ changementEmail.ts   machine à deux étapes, jeton de transition
└─ service.ts           + journal d'audit, notification de l'ancienne adresse
apps/mobile/src/features/reglages/ecrans/EcranChangementEmail.tsx
```

### 3. Base de données

Migration `..._f0_15_changement_email` :

```
demande_changement_email
  id PK · utilisateur_id FK
  nouvel_email · etape(ancienne_verifiee|terminee|abandonnee)
  expire_le · cree_le
  UQ(utilisateur_id) WHERE etape='ancienne_verifiee'
```

Les codes réutilisent `code_otp`, avec un usage distinct pour éviter qu'un code de connexion serve de code de changement.

### 4. Design

Trois pas dans un même écran, avec une frise de progression. Bandeau d'avertissement dès le premier pas si le compte porte un solde disponible.

**Prompt Stitch** — préambule commun, puis :

```
Screen — "Changer mon email", step 1 of 3.
Vertical order: back arrow, title "Changer mon email"; a three-dot step
indicator with step 1 active and labels "Vérifier", "Nouvelle adresse",
"Confirmer"; an amber warning card with a shield icon reading "Votre
numéro Mobile Money reçoit vos ventes. Pour votre sécurité, nous vérifions les deux
adresses."; a read-only field showing the current address "hanta@gmail.com";
explanatory text "Nous allons envoyer un code à cette adresse"; full-width
primary button "Envoyer le code"; a secondary text link at the very bottom
"Je n'ai plus accès à cette adresse".
```

### 5. Backend

| Route | Effet |
|---|---|
| `POST /auth/email/changement` | code à l'ancienne adresse |
| `POST /auth/email/changement/verifier-ancienne` `{ code }` | → `etape=ancienne_verifiee` |
| `POST /auth/email/changement/nouvelle` `{ nouvelEmail }` | refus si adresse déjà prise, **sans le révéler** → code à la nouvelle |
| `POST /auth/email/changement/confirmer` `{ code }` | bascule, courriel à l'ancienne, audit, `identite.email_change` |

**Tests** : parcours complet ; nouvelle adresse déjà utilisée → refus **neutre** *(US-AUTH-06 CA5)* ; code de l'ancienne adresse rejoué au dernier pas → refus ; demande expirée ; l'ancienne adresse reçoit bien la notification ; l'entrée d'audit contient avant/après et l'IP.

### 6. Frontend

Un écran, trois pas, retour arrière possible sans perdre l'avancement. Lien « Je n'ai plus accès à cette adresse » toujours visible, menant à `F0.3`.

```issues
feature: F0.15
titre: Changement d'adresse email avec double vérification
epic: "00"
phase: P1
prio: S
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F0.1]
```

---

## F0.3 — Récupération de compte ★

`P1 · S · complet` — **Dépend de** F0.1, F0.6 · **Règles** R-C14 · **Story** US-AUTH-07

### 1. Conception

**Trois cas, un seul difficile.**

| Cas | Traitement |
|---|---|
| Boîte mail accessible | **Il n'y a rien à récupérer** : un code suffit. C'est le bénéfice direct de `F0.1` |
| Changement de carte SIM | **Aucun effet sur le compte.** Mise à jour du contact de livraison *(F0.16)* |
| Accès perdu à la boîte mail | Récupération assistée, instruite par un opérateur sous 24 h |

Le troisième cas : formulaire (prénom, dernière commande, montant approximatif, numéro de téléphone de livraison), numéro de dossier, engagement de 24 h, **gel des retraits** si le compte porte un solde *(R-C14)*, décision motivée dans les deux sens.

**Pourquoi une instruction humaine.** Automatiser la récupération, c'est créer une porte d'entrée : quiconque connaîtrait le prénom et une commande approximative prendrait le compte. Sur un produit qui conserve l'argent d'autrui, la lenteur est ici une fonctionnalité.

### 2. Structure de code

```
apps/api/src/modules/identite/
├─ routes.ts        + POST /auth/recuperation
├─ recuperation.ts  création du dossier, gel, réattribution
apps/api/src/modules/exploitation/  file « récupérations »
apps/admin/src/pages/recuperations/{Liste,Dossier}.tsx
apps/mobile/src/features/auth/ecrans/EcranRecuperation.tsx
```

### 3. Base de données

Migration `..._f0_3_recuperation_compte` :

```
demande_recuperation
  id PK · numero UQ · utilisateur_cible_id FK null
  email_ancien · email_nouveau null
  prenom_declare · derniere_commande_ref null · montant_approximatif null
  telephone_declare null
  statut(nouvelle|en_instruction|validee|refusee)
  motif_decision null · decide_par_id null · decide_le null
  cree_le · IDX(statut, cree_le)
```

⚠️ **`portefeuille.retraits_geles` est supprimé** *(`DP-07`)*. Le verrou équivalent porte sur `boutique.msisdn_mobile_money` : **aucun changement de numéro pendant une procédure de récupération**. Ancienne rédaction : le gel doit être un état lisible, pas une règle implicite éparpillée.

### 4. Design

Formulaire côté acheteuse, en langage simple, sans jargon. Back-office : file par ancienneté, dossier affichant côte à côte les déclarations et **l'historique réel du compte visé**, pour comparer.

**Prompt Stitch** — préambule commun, puis :

```
Screen — "Récupérer mon compte" (buyer-facing form).
Vertical order: back arrow, title "Récupérer mon compte"; an explanatory
paragraph "Nous allons vérifier que ce compte est bien le vôtre. Une réponse
vous sera donnée sous 24 heures."; field "Votre ancienne adresse email"
placeholder "hanta@gmail.com"; field "Votre prénom" placeholder "Hanta";
field "Votre dernière commande" with helper "Le nom d'un article suffi t —
par exemple : robe wax bleue"; field "Montant approximatif" with an "Ar"
suffix and helper "Une estimation suffit"; field "Numéro de téléphone de
livraison" placeholder "034 12 345 67"; a muted card reading "Vos retraits
sont temporairement bloqués pendant la vérification, pour protéger votre
argent."; full-width primary button "Envoyer ma demande".
```

### 5. Backend

`POST /auth/recuperation` → 202 `{ numeroDossier, delaiHeures: 24 }` — **toujours 202**, même si l'adresse est inconnue *(R-C9)*.
`POST /admin/recuperations/:id/decision` `{ decision, motif, nouvelEmail? }` — motif obligatoire, réattribution suivie d'une vérification par code de la nouvelle adresse, dégel des retraits, audit.

**Tests** : demande sur adresse inconnue → 202 sans fuite ; validation → nouvelle adresse **vérifiée avant** ouverture de session ; refus → compte inchangé, motif notifié ; compte avec solde → `retraits_geles` vrai, retrait refusé pendant l'instruction ; décision journalisée.

### 6. Frontend

Formulaire acheteuse + suivi du dossier par son numéro. **Instruction automatique par `SYS`** *(`DP-05`)* : comparaison sur seuil de concordance, points comparés journalisés. ⚠️ **Aucun recours en cas de refus.** Ancienne rédaction : Back-office : file, dossier, comparaison, décision. Le motif de refus est affiché intégralement à l'utilisatrice — une décision non motivée est vécue comme arbitraire.

```issues
feature: F0.3
titre: Récupération de compte
epic: "00"
phase: P1
prio: S
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F0.1, F0.6]
```

---

## F0.16 — Téléphone en contact de livraison ★

`P1 · S · complet` — **Dépend de** F0.1, F3.3 · **Règles** R-C15, R-C16 · **Story** US-AUTH-08

### 1. Conception

Le numéro est demandé **à la première livraison**, pas à l'inscription. Vérifié par SMS à ce moment-là seulement : le SMS coûte, autant ne le dépenser que là où il sert.

**La règle qui compte** *(R-C16)* : un SMS non reçu **ne bloque jamais un paiement**. Au-delà de 60 s, la commande se poursuit avec un numéro non vérifié, signalé comme tel sur le bordereau. Bloquer un encaissement sur la réception d'un SMS est le pire compromis possible — on perd la vente **et** la confiance, pour un problème qui n'est pas celui de l'acheteuse.

Le numéro n'est **pas unique** : un foyer partage un téléphone, une acheteuse fait livrer chez sa sœur. L'unicité serait une contrainte inventée qui casserait des cas réels.

### 2. Structure de code

```
apps/api/src/modules/identite/routes.ts   + POST /moi/telephone · .../verifier
apps/api/src/modules/notification/sms.ts  fournisseur SMS, repli, coût journalisé
apps/mobile/src/features/livraison/composants/ChampTelephone.tsx
apps/mobile/src/features/livraison/hooks/useVerificationTelephone.ts
```

### 3. Base de données

Aucune table nouvelle : `utilisateur.telephone` et `telephoneVerifieLe` existent depuis `F0.1`. `expedition` gagne `telephone_verifie bool`, figé à la création — **la boutique doit savoir si le numéro qu'elle compose a été confirmé** *(`DP-04`)*.

### 4. Design

Champ intégré au choix de livraison, pas d'écran séparé. Après envoi, 6 cases en ligne et un lien « Continuer sans vérifier » **qui apparaît au bout de 60 s**.

**Prompt Stitch** — préambule commun, puis :

```
Screen — delivery step with phone verification inline.
Vertical order: title "Où livrer votre commande ?"; a selected address card
"Analamahitsy — près de l'épicerie Tsara"; a field labelled "Numéro du
destinataire" pre-filled "034 12 345 67" with a right-aligned "Vérifier" link;
below it, once tapped, an inline block: helper text "Code envoyé par SMS au
034 12 345 67", six small digit boxes, and a muted countdown "0:47"; after the
countdown a secondary text link appears reading "Continuer sans vérifier";
then the order summary rows (sous-total, livraison, total) and a full-width
primary button "Payer 62 000 Ar".
The payment button must never be disabled by the verification state.
```

### 5. Backend

`POST /moi/telephone` `{ telephone }` → code SMS, débit partagé avec l'OTP courriel.
`POST /moi/telephone/verifier` `{ code }` → `telephoneVerifieLe`.
Le paiement ne consulte **jamais** `telephoneVerifieLe` : aucune vérification n'est une condition de paiement *(R-C16)*.

**Tests** : inscription sans numéro demandé ; première livraison à domicile → demandé ; livraison en relais → demandé aussi (le code de retrait part par SMS) ; **paiement autorisé avec numéro non vérifié** ; deuxième commande → pré-rempli, non re-vérifié ; `colis.telephone_verifie` correctement figé.

### 6. Frontend

Champ avec masque `03X XX XXX XX`, clavier numérique, normalisation avant envoi. Le bouton de paiement **n'est jamais désactivé** par l'état de vérification — c'est une assertion de test, pas une intention.

```issues
feature: F0.16
titre: Téléphone en contact de livraison
epic: "00"
phase: P1
prio: S
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F0.1, F3.3]
```

---

## F0.2 — Connexion, session longue, multi-appareil

`P1 · M · complet` — **Dépend de** F0.1 · **Règles** R-C2

> **Conception faite.** Le détail vit désormais dans
> [`docs/specs/F0.2-session-fonctionnel.md`](../docs/specs/F0.2-session-fonctionnel.md)
> et [`docs/specs/F0.2-session-technique.md`](../docs/specs/F0.2-session-technique.md).
> Ce qui suit en est le résumé ; en cas de désaccord, ce sont les spécifications
> qui font foi.

### 1. Conception
Une reconnexion fréquente est rédhibitoire *(R-C2)*. Jeton d'accès court (15 min) et jeton de rafraîchissement long (90 jours glissants, plafonnés à 180), **jusqu'à cinq appareils simultanés** — le sixième évince le plus anciennement utilisé —, liste des sessions consultable et révocable.

**Pourquoi la rotation du jeton de rafraîchissement.** Un jeton long non rotatif volé donne un accès permanent. Avec rotation et détection de réutilisation, un vol est détecté au premier conflit et **la session de cet appareil** est révoquée.

**Deux défauts existants, découverts à la conception et corrigés ici.** `verifierJeton` révoque toute une famille depuis un hook global et non authentifié — c'est un déni de service sur compte, déclenchable avec n'importe quel jeton mort ; il devient une lecture pure. Et le nettoyeur de journaux filtre par nom de clé exact, donc laisserait passer `jetonRafraichissement`.

### 2. Structure de code
`apps/api/src/plateforme/auth.ts` *(rotation, détection de réutilisation, fenêtre de confiance)* · `modules/identite/routes.ts` *(les cinq routes)* · `apps/mobile/src/noyau/session.ts` *(deux secrets, rafraîchissement transparent, file d'attente des requêtes pendant le renouvellement)* · `apps/mobile/src/features/reglages/ecrans/EcranAppareils.tsx`.

### 3. Base de données
**Une ligne par appareil, et non une par rotation** — le secret est stable, seule la génération tourne. Les jetons d'accès vivent dans leur propre table, sans `revoquee_le` : leur validité se lit par jointure, ce qui rend la révocation immédiate sans écriture.

```
session
  id PK · utilisateur_id FK
  empreinte_secret_rafraichissement UK · generation
  grace_jusqu_a · expire_le · expire_absolument_le
  appareil_libelle · derniere_utilisation_le
  revoquee_le null · revoquee_motif null
  IDX(utilisateur_id, expire_le)
  ⚠ famille_id supprimée — la famille EST la session

jeton_acces
  id PK · session_id FK ON DELETE CASCADE
  empreinte UK · cree_le · expire_le
  IDX(session_id) · IDX(expire_le)
  ⚠ REVOKE UPDATE — un jeton d'accès ne se modifie jamais
```

### 4. Design
Écran « Appareils connectés » : liste, appareil courant marqué, « Déconnecter » par ligne et « Déconnecter tous les autres appareils » — le bouton épargne l'appareil courant, et le libellé doit le dire. **Aucune adresse IP n'est affichée** : elle change tous les jours sur un réseau mobile, n'aide personne à reconnaître son téléphone, et fuit à la première capture d'écran partagée.

**Prompt Stitch** — préambule commun, puis :
```
Screen — "Mes appareils" (settings).
A list of device rows, each with a phone icon, device name in primary text
("Tecno Spark 8", "Navigateur Chrome"), secondary text with last activity
("Actif maintenant", "Il y a 3 jours"), and a red text link "Déconnecter".
The current device row shows a green "Cet appareil" badge instead of the link.
At the bottom, a full-width secondary destructive button "Déconnecter partout".
```

### 5. Backend
`POST /identite/rafraichir` (rotation, détection de réutilisation → révocation de **cette session**) · `POST /identite/reverifier` (preuve d'identité, ouvre 10 min de confiance — `R-C17`) · `GET /identite/sessions` · `DELETE /identite/sessions/:id` · `DELETE /identite/sessions`.

Les deux coupures exigent la fenêtre de confiance, sinon **403 `REVERIFICATION_REQUISE`** : sans cela, un voleur détenant une session couperait la propriétaire ligne par ligne.

Le préfixe est `/identite/` et non `/moi/` : le module s'appelle ainsi et déclare déjà tous ses chemins de la sorte. Le jeton de rafraîchissement voyage **dans le corps**, jamais en en-tête, et la rotation ne passe **pas** par `executerUneSeuleFois` — qui écrirait le secret en clair pour 24 h et rendrait 409 sur deux requêtes concurrentes.

**Tests** : rafraîchissement nominal ; rejeu dans la grâce de 60 s → **aucune révocation** ; rejeu hors grâce → **cette session seule** révoquée ; génération supérieure à la courante → session révoquée ; un mauvais secret ne révoque **rien** ; expiration et plafond absolu ; révocation d'une session sans affecter les autres ; deux appareils simultanés.

### 6. Frontend
Intercepteur : sur 401, un seul rafraîchissement en vol, les requêtes concurrentes attendent puis rejouent **avec leur clé d'idempotence d'origine** — une clé neuve ferait exécuter l'écriture deux fois. Sur échec, retour à l'accueil sans perte de contexte de navigation.

Prérequis côté mobile : il n'existe aujourd'hui **aucun magasin de session** — le jeton vit dans un `useState` et le client API n'est instancié nulle part.

```issues
feature: F0.2
titre: Connexion, session longue, multi-appareil
epic: "00"
phase: P1
prio: M
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F0.1]
```

---

## F0.6 — Vérification boutique (KYC)

`P1 · M · complet` — **Dépend de** F0.1, S3 · **Règles** R-V1 à R-V7 · **Décisions** `DP-17`, `DP-18`, `DP-19`

> **Conception faite.** Le détail vit désormais dans
> [`docs/specs/F0.6-verification-fonctionnel.md`](../docs/specs/F0.6-verification-fonctionnel.md)
> et [`docs/specs/F0.6-verification-technique.md`](../docs/specs/F0.6-verification-technique.md).
> Ce qui suit en est le résumé ; en cas de désaccord, ce sont les spécifications
> qui font foi.

### 1. Conception
Numéro mobile money et **nom déclaré du titulaire** → puis, chez le prestataire, pièce d'identité recto/verso et photographie du visage → verdict.

**Deux des cinq écrans annoncés ne sont plus les nôtres** *(`DP-17`)* : le flux est hébergé par le prestataire, donc **aucune image ne traverse l'API JP**. Il se déroule en français *(`DP-19`)*.

**Ce que le prestataire ne fait pas** : aucun recoupement avec un registre malgache, et **aucune vérification du titulaire réel d'un compte mobile money**. `R-V2` est donc ramenée à une concordance **déclarative** — le nom déclaré est confronté à la pièce, ce qui détecte une discordance sans prouver la propriété du compte.

En statut *en cours*, la boutique **peut** préparer son catalogue, elle ne **peut** ni publier de contenu, ni diffuser, ni **mettre en vente** *(R-V1, `DP-07`)*.

Refus **motivé, précis sur ce qui manque** *(R-V3)*. Moins de 18 ans : refus définitif *(R-V6, RB6)*. Un refus de filtrage AML renvoie vers la récupération assistée de `F0.3`, jamais vers un guichet neuf *(`DP-18`)*.

### 2. Structure de code
**Partagé** — `packages/contracts/src/verification.ts` *(les trois routes, les quatre statuts, les neuf motifs)* · `packages/identite/src/verification-{flow,api,labels,hook}.ts` *(transitions pures, client HTTP, libellés MG/FR, boucle de suivi)*.

**Mobile** — `apps/mobile/src/features/verification/ecrans/{EcranVerification,EcranDepot,EcranPassageTemoin}.tsx` · `composants/{cadre,blocs}.tsx` *(dont `BanniereStudio`)* · `hooks/useVerification.ts` · route `app/verification.tsx` · `noyau/abonnements.ts` *(réseau et retour au premier plan, partagés avec F0.1)*.

**Web** — `apps/web/src/features/verification/screens/RetourVerification.tsx`, la page d'atterrissage du navigateur.

**API** *(à écrire)* — `modules/identite/verification.ts` · `accesDocument.ts` *(porte unique, journal avant lecture)* · `prestataire/didit.ts`.

### 3. Base de données
`shop.verification_status` · `verification_request` complétée *(msisdn et nom déclarés, refus définitif)* · **table `verification_session`** — une ligne par tentative chez le prestataire, avec son statut brut · **table `identity_fingerprint`** — HMAC du numéro de pièce, avec son propre `REVOKE UPDATE, DELETE`.

**`identity_document` est supprimée** : elle décrivait un monde où JP détient les fichiers. Aucun champ lu sur la pièce n'entre en base — ni nom, ni date de naissance, ni numéro *(spec §D3)*. Les décisions automatiques et les accès aux pièces restent journalisés *(R-V5, N3.1)*.

### 4. Design

**Deux écrans de capture sur cinq ne sont plus les nôtres.** Le flux est hébergé par le prestataire *(`DP-17`, spec F0.6 §D1)* : la pièce et le visage se photographient chez lui, en français *(`DP-19`)*. Ce qui reste à dessiner, c'est **le tour du trou** — et c'est plus délicat que la capture, parce qu'il faut sortir de l'application et y revenir sans que personne ne se demande où elle est.

| | Écran | Où | Qui le dessine |
|---|---|---|---|
| 1 | Dépôt — numéro Mobile Money et nom du titulaire | `apps/mobile` | **nous** |
| 2 | Passage de témoin — « vous allez sortir de l'application » | `apps/mobile` | **nous** |
| — | Capture pièce recto/verso, capture du visage | navigateur | *prestataire* |
| 3 | Statut — attente, reprise, verdict | `apps/mobile` | **nous** |
| 4 | Bannière permanente du studio | `apps/mobile` | **nous** |
| 5 | Retour de vérification *(le navigateur revient ici)* | `apps/web` | **nous** |
| 6 | Consultation motivée d'une pièce | `apps/admin` | **nous** |

**Trois contraintes qui ne se négocient pas** : cibles tactiles **≥ 48 dp**, contraste **≥ 4,5:1**, et **les quatre états** — chargement, vide, erreur, **hors ligne** *(`packages/ui/src/states.ts`)*. Le préambule de `PLAN_SOCLE §8` n'en demande que trois à Stitch *(default, loading, empty, error)* : **le hors ligne est à réclamer explicitement dans le corps du prompt**, sinon il ne sort jamais. Sur ce parcours, c'est l'état qui compte le plus — on sort de l'application avec un réseau lent, et on y revient sans savoir ce qui s'est passé.

> **Le malgache est ~30 % plus long.** Deux endroits casseront en premier : le motif de refus *(deux lignes en français, trois en malgache)*, sous une bannière et au-dessus de deux boutons ; et « Reprendre la vérification » / « Manohy ny fanamarinana » sur un bouton pleine largeur d'un écran de 5 pouces.

**Prompt Stitch — mobile, écrans 1 et 2** : préambule commun de [PLAN_SOCLE §8](PLAN_SOCLE.md), puis :

```
Screen A — "Vérifier ma boutique", step 1 of 2.
Vertical order: back arrow, title "Vérifier ma boutique", one explanatory line
"Une seule étape chez nous, le reste se fait avec notre partenaire."; a
two-segment progress bar with segment 1 filled; a text input labelled "Numéro
Mobile Money" with numeric keypad, placeholder "034 12 345 67" and helper text
"Le numéro qui recevra vos ventes"; a text input labelled "Nom du titulaire du
compte", value "Rasoa Voahangy", helper text "Exactement le nom qui figure sur
votre pièce d'identité"; an information card with a violet left border reading
"Ce nom sera comparé à votre pièce. S'ils diffèrent, la vérification est
refusée."; full-width primary button "Continuer" pinned to the bottom.

Screen B — handoff, "Munissez-vous de votre CIN".
Vertical order: back arrow, title, an illustration of a hand holding an ID card;
three numbered rows: "1. Photographiez votre pièce, recto et verso",
"2. Photographiez votre visage", "3. Vous revenez ici automatiquement"; a small
grey line "Cette étape se déroule en français chez notre partenaire de
vérification."; full-width primary button "Commencer la vérification"; a
secondary text link "Plus tard".

Also produce Screen B in the offline state: the same layout with the primary
button disabled, and a grey banner at the top reading "Pas de connexion. La
vérification demande du réseau."
```

**Prompt Stitch — mobile, écran 3 (statut) et écran 4 (bannière)** : préambule commun, puis :

```
Screen C — verification status, five variants of the same screen.
Shared layout, vertical order: back arrow, title "Ma vérification", a large
status illustration, a status title, one explanatory line, then a full-width
button area at the bottom.

Variant 1 "En cours, moins de 5 minutes": violet hourglass, title
"Vérification en cours", line "Réponse en général en moins de deux minutes.";
no button, a thin indeterminate progress bar.
Variant 2 "En cours, au-delà de 5 minutes": same, line "Votre dossier demande un
contrôle supplémentaire. Nous revenons vers vous dès qu'il est terminé."
Variant 3 "Reprise possible": orange circle-arrow, title "Vérification
interrompue", line "Vous avez fermé la fenêtre avant la fin. Rien n'est perdu.",
full-width primary button "Reprendre".
Variant 4 "Refusée": red outlined card — NOT a full red background — title
"Vérification refusée", then the reason in two lines: "Le nom du compte Mobile
Money que vous avez indiqué (Rasoa Voahangy) ne correspond pas au nom de votre
pièce.", then a bulleted action line "Corrigez le nom, ou utilisez un compte à
votre nom."; full-width primary button "Recommencer".
Variant 5 "Vérifiée": green check, title "Boutique vérifiée", line "Vous pouvez
mettre vos articles en vente.", a violet "Boutique vérifiée" badge pill, and a
full-width primary button "Mettre un article en vente".

Also produce the loading state (skeleton of the same layout), the error state
(title "Impossible d'afficher votre vérification", body "Réessayez dans un
instant.", button "Réessayer"), and the OFFLINE state (grey banner "Pas de
connexion — dernier état connu", the last known status shown behind it, greyed).

Screen D — a permanent banner shown at the top of the shop studio: violet left
border, shield icon, text "Vérification en cours — vous pouvez préparer votre
catalogue, pas encore vendre.", and a trailing text link "Voir". Produce the
same banner in its refused variant: red left border, "Vérification refusée —
votre pièce n'a pas pu être lue.", link "Corriger".
```

**Prompt Stitch — web** *(`apps/web`, page de retour)* : préambule commun, **ces trois lignes remplacées** — `Desktop and mobile web page, 1280px and 375px frames. No bottom-pinned button: the primary action sits under the content. Same colors, same typography.` — puis :

```
Page — "Retour de vérification", the page the browser lands on when the
verification flow ends.
Vertical order: the JP logo, a violet check-in-shield illustration, title
"Merci, nous avons reçu votre vérification", one line "Le résultat s'affiche
dans l'application JP, sur votre téléphone."; a primary button "Ouvrir
l'application JP"; below it, a small grey line "Vous pouvez fermer cette page."
Produce three variants of this page: received, "flow interrupted" (title
"Vérification interrompue", button "Reprendre dans l'application"), and error
(title "Ce lien n'est plus valide", body "Rouvrez la vérification depuis
l'application JP.").
Keep it to one screen height, no navigation bar, no footer links.
```

**Prompt Stitch — admin** *(`apps/admin`, consultation motivée d'une pièce, spec F0.6 §9)* : préambule commun, mêmes trois lignes remplacées, puis :

```
Page — "Consulter une pièce d'identité", an internal back-office page.
Vertical order: breadcrumb "Vérifications / Dossier 0f2c…", title, a red
warning card reading "Chaque consultation est journalisée : qui, quand, et
pourquoi. Le motif est obligatoire."; a radio-free multiline text field labelled
"Motif de la consultation" with placeholder "Ex. : réquisition judiciaire du
12/09/2026, référence…"; a disabled primary button "Afficher la pièce" that only
becomes enabled once the reason is non-empty; below, a table of the previous
accesses with columns "Date", "Compte", "Motif".
Produce a second frame after the button is pressed: the document displayed with
a countdown chip "Lien valable 2 minutes", and no download button.
```

**Ce que Stitch ne doit pas inventer.** Pas de cadre de capture, pas de viseur d'appareil photo, pas de barre de progression à cinq segments : **ces écrans ne nous appartiennent plus.** Si une maquette en fait sortir un, c'est le signe que le prompt a été repris de l'ancienne rédaction.

### 5. Backend
`POST /boutique/verification` *(JSON : `{ msisdn, nomTitulaire }` — plus de multipart, il n'y a plus de fichier)* · `GET /boutique/verification` · `POST /boutique/verification/tentative` · **`POST /prestataires/didit/webhook`**, publique et signée.

**Le webhook n'est qu'un signal** : on ne lit jamais son corps, on relit `GET /decision/` à la source *(spec §D2)*. Signature vérifiée sur les **octets bruts** — donc un `addContentTypeParser` restreint à cette route. Transition en compare-and-swap sur `decided_at IS NULL`, promotion de la boutique dans la même transaction. Un balayage de réconciliation rattrape les webhooks perdus : Didit abandonne après deux réessais.

**Blocage de la mise en vente** contrôlé dans la publication d'article **et** le démarrage de direct *(`DP-07`)* — plus dans le paiement : l'argent va directement à la boutique, il serait trop tard.

**Tests** : signature invalide, horodatage hors fenêtre, environnement mélangé → 401 ; même événement deux fois → une seule transition ; `Approved` puis `In Review` en retard → la boutique reste vérifiée ; mineur → refus définitif et seconde soumission refusée ; pièce déjà liée à un autre compte → refus ; catalogue autorisé en `pending`, mise en vente refusée ; **aucun nom, aucune date de naissance, aucun numéro de pièce en base** après un cycle complet.

### 6. Frontend
**Fait.** Deux champs, un passage de témoin qui annonce la sortie de l'application et la langue, un écran de statut qui se met à jour seul. Pas de capture, donc pas de compression : il n'y a plus d'image à envoyer.

Trois moments redemandent l'état, et aucun ne suffit seul — **retour au premier plan** *(le retour de navigateur)*, retour du réseau, et une boucle courte tant que le dossier est en cours *(5 s, 30 s en économie de données)*. Quatre statuts donnent **six vues** : l'écran change de phrase au-delà de cinq minutes sans que l'état produit change *(décision D8)*.

Hors ligne, le dernier état connu reste affiché, grisé, sous le bandeau. L'URL du prestataire est un droit au porteur : elle ne survit pas à l'écran. `BanniereStudio` est livrée et attend le studio *(tranche 1)*.

```issues
feature: F0.6
titre: Vérification boutique (KYC)
epic: "00"
phase: P1
prio: M
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F0.1]
```

---

## F0.7 — Badge boutique vérifiée

`P1 · M · complet` — **Dépend de** F0.6 · **Règles** R-V1, R-Z2 · **Décisions** `DP-01`, `DP-17`

> **Conception faite.** Le détail vit dans
> [`docs/specs/F0.7-badge-fonctionnel.md`](../docs/specs/F0.7-badge-fonctionnel.md)
> et [`docs/specs/F0.7-badge-technique.md`](../docs/specs/F0.7-badge-technique.md).
> En cas de désaccord, ce sont les spécifications qui font foi.

### 1. Conception
Le badge apparaît sur : vignette de direct, fil, fiche produit, vitrine, profil créatrice, panier, écran de paiement, facture *(CDC §5.1.3)*. Un appui affiche : *« L'identité de la personne derrière cette boutique a été vérifiée par JP : pièce d'identité et photo du visage. »*

**L'ancienne phrase — « Identité et compte mobile money vérifiés par JP » — est fausse depuis F0.6** : le titulaire Mobile Money est déclaré, pas vérifié *(`DP-17`)*. Un seul badge *(`DP-01`)* ; aucune mention « non vérifiée ». Sur la facture, le badge est **figé à l'émission**.

### 2. Structure de code
`packages/ui` — `verifiedBadge(taille, texte)`, une **primitive** et non un composant *(le paquet n'en contient aucun)*, au ton `identity` fixé *(violet, `R-Z2`)* ; le rendu vit dans `apps/mobile` et `apps/web`. `packages/identite` — les libellés de la feuille, FR et MG. `packages/contracts` — `shop.ShopSummarySchema` *(strict)* porte **`verifiee: boolean`**, embarqué par toutes les réponses qui affichent une boutique ; jamais `verification_status`. `shop.toShopSummary` est le seul endroit où la règle du badge s'écrit.

### 3. Base de données
Aucune table. `shop.verification_status` suffit, lu dans les projections de liste. `invoice.shop_verified` *(figé à l'émission)* est ajouté par l'épique 04, qui écrit la facture.

### 4. Design

**Un seul composant, huit emplacements, trois tailles** *(spec F0.7 fonctionnel §2, primitive `verifiedBadge` de `packages/ui`)*. Le badge n'a **qu'une variante** *(`DP-01`)* ; quand la boutique n'est pas vérifiée, il est **absent** — ni pastille grise, ni mention « non vérifiée ».

| # | Emplacement | Où | Taille |
|---|---|---|---|
| 1 | Vignette de direct | `apps/mobile` | `small` |
| 2 | Carte du fil | `apps/mobile` | `small` |
| 3 | Fiche produit | `apps/mobile` · `apps/web` | `medium` |
| 4 | En-tête de vitrine | `apps/mobile` · `apps/web` | `large` |
| 5 | Profil créatrice *(boutiques mises en avant)* | `apps/mobile` | `small` |
| 6 | Panier *(ligne de boutique)* | `apps/mobile` | `small` |
| 7 | Écran de paiement | `apps/mobile` | `medium` |
| 8 | Facture | `apps/mobile` · `apps/web` | `medium` |

**Quatre contraintes qui ne se négocient pas** :

- **Violet `#7C2D92` seulement** *(`R-Z2`)* — jamais le framboise de l'action, jamais le vert de « payée ». Le badge se touche, et c'est pourtant une preuve, pas un bouton.
- **Zone touchable ≥ 48 dp**, même quand la pastille en fait 18 : elle s'étend autour, sans grossir la pastille.
- **Contraste ≥ 4,5:1** — texte blanc sur violet, 7,9:1, vérifié par test.
- **Le malgache est plus long ici** : « Mpivarotra azo antoka », 21 caractères, contre 17 pour « Boutique vérifiée » — un quart de plus. **C'est la petite taille qui cassera** — sur une ligne de liste, à côté d'un nom de boutique long, dans 375 px. La règle : la pastille ne passe **jamais** à la ligne ; c'est le nom de la boutique qui se tronque, avec des points de suspension.

**Prompt Stitch n° 1 — la planche du composant** : préambule commun de [PLAN_SOCLE §8](PLAN_SOCLE.md), puis :

```
Component sheet — "verified shop" badge.
A rounded pill: a white shield-check icon and a white label, on the identity
violet #7C2D92. Never raspberry, never green. One variant only.
Grid: three rows for three sizes — small (14px icon, 13px text, inline in a
list row), medium (16px icon, 13px text, on a product card), large (20px icon,
16px text, on a shop header) — and two columns for two languages: French
"Boutique vérifiée" and Malagasy "Mpivarotra azo antoka".
Under each small badge, draw a dashed 48x48 touch area around it to show the
tap target is larger than the pill.
Then show a bottom sheet that opens when the badge is tapped, in French and in
Malagasy, side by side: a violet shield icon, title ("Boutique vérifiée" /
"Mpivarotra azo antoka"), body ("L'identité de la personne derrière cette
boutique a été vérifiée par JP : pièce d'identité et photo du visage." /
"Nohamarinin'i JP ny maha-izy azy ny olona ao ambadiky ity fivarotana ity:
karapanondro sy sarin'ny tarehy."), and a full-width button ("J'ai compris" /
"Azoko"). The sheet's button uses the standard primary button style.
```

**Prompt Stitch n° 2 — le badge en situation, mobile** : préambule commun, puis :

```
Six frames, 375px wide, each shown twice: once for a verified shop (badge
present) and once for a shop that is NOT verified (badge simply absent — no grey
badge, no "non vérifiée" text, nothing in its place).
1. Live thumbnail: a 16:9 video still, a raspberry "EN DIRECT" pill top-left,
   below it the shop name "Rasoa Mode" followed by the SMALL violet badge.
2. Feed card: a square photo, the shop name with the SMALL badge, a caption,
   a "Suivre" text link.
3. Product page: photo carousel, price in Ariary, then a shop row with logo,
   name and the MEDIUM badge, above the full-width "Je prends" button.
4. Shop header: cover image, round logo, shop name on one line and the LARGE
   badge on the line below, followers count, "Suivre" button.
5. Cart: two groups of items, one per shop; each group header shows the shop
   name with the SMALL badge.
6. Payment screen: the amount in large type, the line "Vous payez directement
   la boutique", the shop name with the MEDIUM badge, the full-width pay
   button.
Also produce frame 2 in Malagasy with a long shop name ("Fivarotana
Ravaohangy sy ny Zanany"): the badge stays on one line and the shop name is
truncated with an ellipsis.
```

**Prompt Stitch n° 3 — web** *(`apps/web`)* : préambule commun, **ces trois lignes remplacées** — `Desktop and mobile web page, 1280px and 375px frames. No bottom-pinned button: the primary action sits under the content. Same colors, same typography.` — puis :

```
Two pages.
A — Public shop page header: cover, logo, shop name with the LARGE violet
badge, a "Voir dans l'application" button. Tapping or hovering the badge opens
a popover with the same title, body and "J'ai compris" as the mobile sheet.
B — Invoice: an identity-violet header band (#5B1D6D) with the JP logo and the
invoice number; seller block "Rasoa Mode" with the MEDIUM badge; buyer block;
lines; total in Ariary. Produce a second invoice for a seller that was not
verified on the sale date: same layout, no badge, nothing in its place.
```

**Ce que Stitch ne doit pas inventer.** Pas de variante « Particulier vérifié » *(`DP-01`)*, pas de pastille grise « Non vérifiée », pas de badge vert ou framboise, **et aucune mention de Mobile Money dans la feuille** — le titulaire du compte est déclaré, pas vérifié *(`DP-17`)*. L'ancien prompt de ce mini-plan dessinait une grille 3 × 3 avec ces variantes : si une maquette en fait sortir une, c'est qu'il a été repris.

**Maquettes retenues** *(projet Stitch `4954104927589180637`, revue du 03/10/2026)* :

| Usage | Écran Stitch | Réserves |
|---|---|---|
| Le composant — tailles, couleur, feuille FR et MG | `d3d8bea176244cb2b8ff089e6951ee2e` | La petite pastille y passe sur deux lignes dans la « rangée de liste » : **interdit** *(RG-7)* |
| Le badge en situation, six écrans mobiles, avec et sans badge | `10cda976098f48c68c4e08834c663e9b` | Aucune mention « vérifié » à côté d'un numéro Mobile Money |
| Web — vitrine publique et fenêtre explicative | `cc4120172cb34fec9a11172bb9ebd7d4` | — |
| Facture FR/MG, avec et sans badge — **mise en page seulement**, pour l'épique 04 | `b54b69eecc6043bea5f3ee9d819ab000` | Retirer « Compte Mobile Money validé », « NIF/STAT contrôlé », « Registre MGA », « Séquestre » / « Escrow » : JP ne vérifie ni l'un ni l'autre, et ne retient pas l'argent *(`DP-07`, `DP-17`)* |

**Rejetées** : les variantes qui affichent une date de vérification (« certifié depuis 2022 »), un « registre validé », un « Garanti JP », un « KYC niveau 2 », une mention « Non vérifié » ou « Particulier ». Stitch invente des garanties quand on ne les lui interdit pas ; la liste ci-dessus est à ajouter en « Hard rules » au bas de chaque prompt.

### 5. Backend
**Fait (#21).** Une porte unique : `SELECT_RESUME_BOUTIQUE` *(le `select` Prisma, posable dans un `findMany` ou un `include`, donc sans requête par vignette)* et `resumeBoutique` *(délègue à `toShopSummary`)*, exportés par la façade `modules/identite`. Catalogue, direct, contenu et commande les **importeront** dès qu'ils rendront une boutique ; aucune de leurs routes n'existe encore.

**Test transverse** : seul le module `identite` lit `verificationStatus` — tout autre fichier de `apps/api/src` qui le lit fait échouer la CI. Il porte sur le code, pas sur les réponses, pour attraper la route qu'on n'aura pas pensé à tester.

### 6. Frontend
Composant partagé, utilisé aux 8 emplacements. Test de rendu par emplacement.

```issues
feature: F0.7
titre: Badge boutique vérifiée
epic: "00"
phase: P1
prio: M
etapes: [conception, squelette, design, backend, frontend]
depend: [F0.6]
```

---

## F0.11 — Suppression et désactivation de compte

`P1 · M · complet` — **Règles** conformité, N3.x

### 1. Conception
Deux gestes différents, à ne pas confondre. **Désactivation** : réversible, le compte disparaît des vues publiques. **Suppression** : irréversible, anonymisation.

**Ce qui est conservé après suppression, et pourquoi** — les écritures financières et les factures *(C4)* : elles sont la preuve en cas de litige et une obligation comptable. Elles sont **désolidarisées de l'identité** : `utilisateur` est anonymisé, `ecriture_financiere` conserve le montant et la référence, plus le nom.

Blocages : suppression impossible avec une commande en cours, un litige ouvert, ou un solde non retiré. Chaque blocage est expliqué avec **l'action pour le lever**.

### 2. Structure de code
`modules/identite/suppression.ts` (anonymisation, cascade contrôlée) · `jobs/suppressionCompte.ts` (différé de 30 jours, annulable) · `apps/mobile/src/features/reglages/ecrans/{EcranDesactivation,EcranSuppression}.tsx`.

### 3. Base de données
`utilisateur.statut(actif|desactive|supprime)`, `suppression_demandee_le`. Anonymisation : `email = 'supprime+<id>@jp.invalid'`, `prenom = 'Utilisateur supprimé'`, photo effacée, `identite_externe` supprimée, documents d'identité **effacés** (pas anonymisés).

### 4. Design
Écran de suppression listant les conséquences en clair et les blocages éventuels. Double confirmation par saisie.

**Prompt Stitch** — préambule commun, puis :
```
Screen — "Supprimer mon compte".
Vertical order: back arrow, title; a red-bordered card listing consequences with
X icons: "Vos commandes passées ne seront plus consultables", "Votre cagnotte de
4 500 Ar sera perdue", "Vos avis resteront en ligne, sans votre nom"; a blocking
amber card with a lock icon reading "1 commande en cours — vous pourrez supprimer
votre compte après la livraison" and a link "Voir ma commande"; a field labelled
'Tapez "SUPPRIMER" pour confirmer'; a full-width red destructive button
"Supprimer définitivement", disabled; a secondary text link "Désactiver
temporairement à la place".
```

### 5. Backend
`POST /moi/desactivation` · `POST /moi/suppression` (contrôle des blocages, différé 30 jours) · `DELETE /moi/suppression` (annulation).

**Tests** : suppression refusée avec commande en cours, litige, solde ; anonymisation effective ; **écritures financières conservées** ; documents d'identité effacés ; annulation dans les 30 jours ; les listes d'abonnés et de clientes sont à jour après suppression *(US-SOCIAL-04, US-FID-03)*.

### 6. Frontend
Parcours volontairement peu fluide : deux écrans, une saisie de confirmation. Alternative de désactivation toujours proposée.

```issues
feature: F0.11
titre: Suppression et désactivation de compte
epic: "00"
phase: P1
prio: M
etapes: [conception, squelette, bdd, design, backend, frontend]
depend: [F0.1]
```

---

## F0.5 — Profil acheteur

`P1 · S · moyen`

**Conception** — prénom, photo, tailles (haut, bas, chaussures), morphologie, budget habituel, styles, couleurs. Alimente le fil « Pour toi » *(R-K8)*, la présélection de taille au « Je prends » *(R-J1)*, le filtre par taille *(F8.3)* et la comparaison aux mesures d'un article *(R-H4)*. Renseigné au quiz de style *(F17.9)*, modifiable ensuite.

**Base de données** — `profil_acheteur` (CDC §3.1), un enregistrement par utilisateur.

**Backend** — `GET/PUT /moi/profil`. Les tailles sont des chaînes normalisées (« M », « 38 »), avec table de correspondance dans `packages/contracts` : « 38 » et « M » doivent filtrer pareil.

**Design** — écran de réglages en sections. Prompt Stitch : *profile settings screen, sections "Mes tailles" (three dropdown rows: Haut, Bas, Chaussures), "Ma morphologie" (four selectable illustrated cards), "Mon budget habituel" (a range slider showing "10 000 – 80 000 Ar"), "Mes styles" (multi-select chips: Classique, Moderne, Wax, Sport, Soirée), each section with a muted helper line explaining what it improves.*

**Frontend** — `features/profil/`. Les valeurs pré-remplissent les filtres et la feuille « Je prends ».

```issues
feature: F0.5
titre: Profil acheteur
epic: "00"
phase: P1
prio: S
etapes: [conception, bdd, design, backend, frontend]
depend: [F0.1]
```

---

## F0.8 — Choix de la langue malgache / français

`P1 · S · moyen`

**Conception** — bascule à tout moment, sans redémarrage. Le malgache est **la langue par défaut**, avec détection de la langue de l'appareil au premier lancement. **Contrainte de conception permanente** : les libellés malgaches sont environ 30 % plus longs — aucun bouton ni onglet ne doit tronquer, et c'est un point de recette visuelle, pas une découverte tardive.

**Base de données** — `utilisateur.langue(mg|fr)`. Les notifications et les courriels utilisent cette valeur, jamais la langue de l'appareil au moment de l'envoi.

**Backend** — `PUT /moi/langue`. Les messages d'erreur sont traduits **côté serveur** à partir du code stable, pas côté client.

**Design** — deux lignes dans les réglages. Prompt Stitch : *language settings, two large selectable rows "Malagasy" and "Français", each with a radio on the right and the language name written in that language; a muted line at the bottom "Les notifications et les factures utiliseront cette langue."*

**Frontend** — `packages/i18n`, changement à chaud, formats de date et de montant liés à la langue.

```issues
feature: F0.8
titre: Choix de la langue malgache / français
epic: "00"
phase: P1
prio: S
etapes: [conception, bdd, design, backend, frontend]
depend: []
```

---

## F0.9 — Mode économie de données

`P1 · S · moyen`

**Conception** — ce n'est pas un interrupteur décoratif *(CDC §10.2)*. Il doit réellement : réduire la qualité vidéo par défaut, désactiver la lecture automatique, limiter le préchargement à **un seul** contenu, servir des images en basse définition, et **s'activer automatiquement** sur détection d'un débit faible, avec un bandeau proposant la bascule.

**Base de données** — `utilisateur.mode_economie bool` + réglage local (le mode doit fonctionner avant même la connexion).

**Backend** — l'en-tête `X-Mode-Economie` fait varier les tailles d'image servies et la qualité vidéo proposée. Aucun écran ne demande une image pleine résolution dans une liste, mode économie ou non *(C1, C2)*.

**Design** — un interrupteur dans les réglages, un bandeau contextuel. Prompt Stitch : *settings row with a toggle labelled "Économie de données", helper text "Images allégées, vidéos sans lecture automatique"; and separately a slim top banner over a feed reading "Connexion lente — passer en mode léger ?" with "Activer" and a dismiss X.*

**Frontend** — contexte global lu par le lecteur vidéo, le composant image et le préchargeur du fil.

```issues
feature: F0.9
titre: Mode économie de données
epic: "00"
phase: P1
prio: S
etapes: [conception, bdd, design, backend, frontend]
depend: []
```

---

## F0.10 — Consultation en invité

`P1 · S · moyen`

**Conception** — tout est consultable sans compte : fil, clips, stories, fiches, vitrines, replays, pages d'événement *(R-W6)*. L'inscription se déclenche **au « Je prends »**, et **la réservation est posée avant l'inscription** *(US-VENTE-08 CA2)*. Perdre l'article pendant l'inscription tue la première conversion — c'est le point critique de cette fonctionnalité, pas l'accès invité lui-même.

**Base de données** — `reservation.utilisateur_id` doit accepter une réservation rattachée à une **session invitée** puis transférée au compte créé. Table `session_invitee (id, cree_le, expire_le)`, transfert dans la transaction de création de compte.

**Backend** — routes publiques marquées explicitement dans le routeur (liste blanche, jamais l'inverse). `POST /reservations` accepte un jeton d'invité et pose la réservation ; le rattachement se fait à l'ouverture de session.

**Design** — bandeau d'explication de JP en une phrase pour l'invité, aucun mur de connexion. Prompt Stitch : *a product feed with a slim persistent bottom bar reading "Vos achats sont protégés par JP" and a "Créer mon compte" link, and a product sheet where the primary button reads "Je prends" with a small line underneath "Inscription en 2 écrans, votre article est réservé".*

**Frontend** — session invitée locale, reprise exacte du parcours après inscription (article, taille, quantité conservés).

```issues
feature: F0.10
titre: Consultation en invité
epic: "00"
phase: P1
prio: S
etapes: [conception, bdd, design, backend, frontend]
depend: [F0.1]
```

---

## F0.12 — Blocage d'un utilisateur

`P2 · C · cadre`

**Conception** — un utilisateur peut en bloquer un autre : plus de commentaires, plus de questions, plus de visibilité mutuelle des contenus. Distinct de la **sanction** *(F6.8, F19.9)*, qui est une décision de la plateforme. Se combine avec la restriction de commentaires *(F19.2)* et le filtre de mots *(F19.11)*.

**Impact base de données** — table `blocage (bloqueur_id, bloque_id, cree_le)`, PK composite. À filtrer dans : commentaires, questions d'article, chat de direct, listes d'abonnés, fil.

**Endpoints pressentis** — `POST /blocages`, `DELETE /blocages/:id`, `GET /moi/blocages`.

**Point d'attention** — un blocage n'empêche **pas** une transaction déjà engagée d'aller à son terme, ni un litige d'être instruit. Ne pas mélanger la protection sociale et l'exécution commerciale.

```issues
feature: F0.12
titre: Blocage d'un utilisateur
epic: "00"
phase: P2
prio: C
etapes: [conception, bdd, backend, frontend]
depend: [F0.1]
```

---

*Épique suivante : [EP01-catalogue](EP01-catalogue.md) — catalogue et vente hors direct.*
