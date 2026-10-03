---
'@jp/api': minor
---

# F0.6 — base de données : vérification boutique (KYC)

Issue #14. Deux niveaux : le **dossier** (`verification_request`, ce que la
boutique voit) et la **tentative** (`verification_session`, un passage chez
Didit). Aucune donnée lue sur la pièce n'entre en base : ni nom, ni date de
naissance, ni numéro, ni URL de session (spec D3).

## Ce qui a été construit

- **Migration `20260926120000_f0_6_verification_tentatives`**, dans une
  transaction, avec son inverse exact dans `down.sql`.
- `verification_request` gagne `declared_msisdn`, `declared_holder_name`,
  `definitive_refusal`.
- Table **`verification_session`** : statut brut du prestataire (texte, pas une
  énumération — D10), un verdict booléen par contrôle, codes d'avertissement,
  `last_checked_at` pour la réconciliation.
- Table **`identity_fingerprint`** : HMAC du numéro de pièce, clé primaire =
  « une pièce, un compte ».
- Modèles Prisma `VerificationSession`, `IdentityFingerprint`, relations sur
  `VerificationRequest` et `User`.

## Ce que la base garantit seule

| Garantie | Mécanisme | Ce qu'elle empêche |
|---|---|---|
| Une empreinte ne s'efface ni ne se modifie | `REVOKE UPDATE, DELETE` | un mineur refusé qui efface sa ligne et redépose (R-V6) |
| Une empreinte est un HMAC | `CHECK ^[0-9a-f]{64}$` | un numéro de pièce rangé en clair par erreur |
| Décidée ⇔ finale | `CHECK` sur `decided_at` / `provider_status` | un rejeu qui « décide » deux fois la même tentative |
| Une tentative décidée est figée | déclencheur, tous rôles | un retour de `Approved` à `In Review` |
| Une tentative ne s'efface pas | `REVOKE DELETE` | la perte de la seule trace du décideur (DP-05) |
| Refus définitif ⇒ refus | `CHECK` | un blocage sans verdict |
| Un dossier fermé pour minorité le reste | déclencheur, tous rôles | `definitive_refusal = false` qui rouvre R-V6 sur le même compte |

## Pourquoi ces choix, et pas d'autres

- **Une migration nouvelle** plutôt que compléter `20260918…` : une migration
  appliquée ne se réécrit pas (somme de contrôle Prisma).
- **Un déclencheur** plutôt que `REVOKE UPDATE` : les verdicts s'écrivent après
  la création, `UPDATE` doit rester permis tant que la tentative est ouverte.
- **Pas d'index unique « une tentative Approved par dossier »** : une tentative
  approuvée par Didit peut être refusée par JP (nom non concordant, réparable),
  et la suivante violerait l'index sur un dossier sain.
- **L'empreinte en texte hexadécimal**, pas en `BYTEA` : lisible dans un journal
  d'incident, sans gain de place à ce volume.

## Le contrat laissé au backend (#16)

Tout `UPDATE verification_session` porte `AND decided_at IS NULL`, et les
verdicts s'écrivent dans la requête du compare-and-swap. Un rejeu tardif touche
alors zéro ligne au lieu de heurter le déclencheur. Détail : spec §3.6.

## Correctifs inclus

- `schema.prisma` ne compilait plus : la relation
  `PasswordRecoveryRequest.decidePar` est rétablie telle que la base la porte.
- `verification_request.statut` gagne `@map("state")` : Prisma cherchait une
  colonne renommée à l'anglicisation.

## Tests

`apps/api/test/verification-schema.test.ts` — 20 tests sur PostgreSQL réel :
droits (`42501`), unicité (`23505`), `CHECK` (`23514`), déclencheur (`P0001`),
compare-and-swap (1 ligne puis 0), et aucune colonne qui évoque une donnée de la
pièce.
