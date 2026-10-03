---
'@jp/api': minor
'@jp/i18n': minor
---

# F0.6 — backend : vérification boutique (KYC)

Issue #16. Le parcours serveur complet, du dépôt au verdict : Didit capture la
pièce et le visage, JP ne garde que des booléens, des codes et une empreinte.

## Ce qui a été construit

- **Quatre routes** : `POST /boutique/verification` (déposer),
  `GET /boutique/verification` (suivre), `POST /boutique/verification/tentative`
  (reprendre ou recommencer), `POST /prestataires/didit/webhook` (public, signé).
- **Le client Didit** derrière une interface `Prestataire` : créer une session,
  lire une décision, obtenir un lien de pièce. Aucun champ non nommé par le
  schéma n'entre dans le processus (D3).
- **La lecture du verdict**, pure : un motif par point de contrôle, la minorité
  en premier, l'empreinte HMAC du numéro de pièce.
- **La décision en compare-and-swap** : tentative, dossier, boutique et
  empreinte dans une transaction ; un rejeu ou deux travailleurs simultanés ne
  produisent qu'une transition.
- **La réconciliation** toutes les dix minutes, et la purge des tentatives de
  plus de trente jours.
- **`accesDocument`**, la porte unique vers une image de pièce : motif écrit,
  journal d'abord, lien ensuite.
- Une **septième file**, `verification`, consommée par un processus à part
  (`pnpm --filter @jp/api travailleurs`).
- Cinq messages d'erreur en anglais, français et malgache.

## Pourquoi ces choix, et pas d'autres

- **Pas de `executerUneSeuleFois`** : elle garderait 24 h en base une réponse
  qui porte l'URL de session, un droit au porteur. L'idempotence vient de
  `vendor_data`, de `provider_session_id` et d'un verrou consultatif.
- **Un verrou consultatif** plutôt qu'un index unique : le second appui attend
  et reçoit le même dossier, au lieu d'échouer.
- **Didit appelé avant la transaction** : un prestataire en panne ne laisse rien
  derrière lui, et aucun verrou n'est tenu pendant un appel sortant.
- **`GET` rend `url: null`** : la route est interrogée toutes les quelques
  secondes ; « Reprendre » passe par `POST /tentative`.
- **`FULL_NAME_MISMATCH_WITH_PROVIDED`** pour la discordance de nom, et non
  `DATA_INCONSISTENT` comme l'écrivait la spec : vérifié dans la documentation
  de Didit.
- **Aucun paquet ajouté** : `fetch` natif, `node:crypto`, Zod.

Le détail — fichiers, ordre d'exécution, seize décisions avec l'option
écartée — est dans la spec technique §8.6.

## Base de données — `20261003080000_f0_6_verification_garanties`

Une migration posée après celle de #14 (qui ne se réécrit pas) :

- **`last_checked_at`** : la réconciliation ne relit pas une tentative lue il y
  a moins de dix minutes.
- **`CHECK` décidée ⇔ finale** : `decided_at IS NULL` veut dire exactement
  « verdict pas encore rendu » — c'est la condition du compare-and-swap.
- **Deux déclencheurs** : une tentative décidée ne se modifie plus, un dossier
  fermé pour minorité ne se rouvre pas — pour tous les rôles, propriétaire
  compris.
- **`warnings NOT NULL`**.
- **L'index « une seule tentative `Approved` par dossier » est retiré.**
  `provider_status` recopie le prestataire, qui peut approuver une tentative
  abandonnée en retard ET celle qui l'a remplacée : l'index faisait échouer la
  seconde, et la boutique restait `pending` alors qu'elle était approuvée. On
  ne pose pas d'unicité sur une colonne qui recopie un tiers.

Inverse exact dans `down.sql`.

## Configuration

Sept variables, dans `.env.example` (cinq requises, `DIDIT_ENVIRONNEMENT` et `DIDIT_URL_BASE` facultatives). Aucune posée : l'API démarre, la
vérification répond 503. À moitié posées : l'API refuse de démarrer.

## Tests

Environ 210 tests nouveaux : client Didit, signature du webhook, lecture du verdict,
service sur PostgreSQL réel (concurrence, rejeu, minorité, pièce déjà utilisée,
réconciliation), routes HTTP, configuration.
