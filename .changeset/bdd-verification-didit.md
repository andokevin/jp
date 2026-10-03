---
---

# F0.6 — base de données : vérification boutique (KYC)

La migration `20260918000000_f0_6_verification_boutique`, laissée vide par le
squelette, est écrite. Elle pose le modèle de la spécification technique §3.

## Ce que la base porte maintenant

**Deux niveaux.** Le dossier (`verification_request`) gagne trois colonnes :
`declared_msisdn`, `declared_holder_name`, `final_refusal`. La tentative
(`verification_session`) est une table nouvelle. Chaque passage chez le
prestataire y crée une ligne, avec ses verdicts point par point et le statut
brut du prestataire en texte (D10).

**`identity_fingerprint` remplace `identity_document`.** JP ne détient plus de
pièce, seulement l'empreinte HMAC de son numéro. La clé primaire est
l'empreinte : une pièce appartient à un compte et à un seul.

## Les garanties que Prisma ne sait pas écrire

- **Index unique partiel**
  `(request_id) WHERE provider_status = 'Approved'` : une seule tentative
  approuvée par dossier (invariant 2). Les refus et les expirations
  s'empilent librement, sinon une boutique refusée ne pourrait jamais
  réessayer.
- **`CHECK` de forme sur l'empreinte** (`^[0-9a-f]{64}$`) : un numéro de CIN
  écrit en clair par erreur est refusé par la base (D3).
- **`CHECK final_refusal = false OR state = 'rejected'`** : un refus
  définitif est forcément un refus.
- **`REVOKE UPDATE, DELETE` sur `identity_fingerprint`.** C'est la troisième
  fois que le piège `ALTER DEFAULT PRIVILEGES` se présente. Une empreinte
  effaçable rendrait `R-V6` contournable.
- **`REVOKE DELETE` sur `verification_session`** : la tentative est la seule
  trace de la décision (`DP-05`). `UPDATE` reste permis.

## Une dérive corrigée au passage

Le schéma Prisma déclarait `VerificationRequest.statut` sans `@map`. Prisma
visait donc une colonne `statut`, alors qu'elle s'appelle `state` depuis
l'anglicisation. La première requête du backend aurait échoué. Les quatre
contraintes et index de la table, restés en français, sont renommés. Plus
aucune dérive sur les tables F0.6.

## Un piège rencontré dans les tests

`ON DELETE RESTRICT` lève `23001` (`restrict_violation`), et non `23503`
(`foreign_key_violation`) : ce dernier est le code de `NO ACTION`.

## Hors sujet, mais bloquant pour la CI

`pnpm-lock.yaml` ne suivait plus les `overrides` de `package.json`
(`@xmldom/xmldom`, `js-yaml`), ajoutés sans régénérer le lockfile.
`pnpm install --frozen-lockfile` échouait. Le lockfile est régénéré.
