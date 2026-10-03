## F1.15 — Achat immédiat depuis la fiche article, hors direct

Spec : `docs/specs/F1.15-achat-immediat.md` · design : `docs/design/F1.15-achat-immediat.md`. Posée sur F1.11.

- **Feuille « Je prends » partagée** entre le direct et le catalogue. Elle ne connaît rien du direct : un test vérifie qu'elle n'importe rien de ce domaine.
  - Toute sa logique est une machine à états pure (`feuille.ts`) : présélection de la taille du profil, quantité bornée, puis l'issue décidée par la réponse du serveur (réservée, en file, rupture, indisponible, erreur réessayable).
- **Rupture traitée à l'écran** : « Désolé, le dernier vient de partir », ou « Il n'en reste que n ». Les tailles proposées sont celles de la fiche relue.
- **Délai d'expédition affiché avant le bouton.** Le bouton « Je prends » reste fixé en bas ; quand l'achat est fermé, un motif le remplace : la boutique n'encaisse pas encore, ou l'article ne s'achète qu'en direct.
- **Serveur** :
  - la colonne `article.live_purchase_enabled`, qui existait sans être lue nulle part, est renommée `direct_purchase_enabled` : son ancien nom parlait de direct, alors qu'elle porte l'achat immédiat hors direct ;
  - le moteur de réservation refuse `ENCAISSEMENT_INDISPONIBLE` si la boutique n'est pas vérifiée ou n'a pas de mobile money, quelle que soit l'origine ;
  - une réservation catalogue est refusée si l'achat depuis la fiche est coupé (`article.direct_purchase_enabled`, `PATCH { directPurchase }`) ;
  - RR-4 reste idempotent : une demande rejouée rend toujours la réservation existante.
- **Invitée** : elle réserve sans compte ; le jeton est créé au premier « Je prends ». Elle crée ensuite son compte, puis revient sur la fiche avec la feuille ouverte : même taille, même quantité, minuteur en cours.
- **Réglage R-H8** : `delai_acceptation_direct_s` (30 min), toujours plus court que le délai hors direct.
- **Pas de frais ni de « Payer » dans cette PR** : le récapitulatif, les frais et le paiement arrivent avec F3.2, F3.5 et F4.1. La feuille annonce les frais pour l'étape suivante, avant tout paiement (RB7).

Revue (agent `reviewer`) : deux bloquants et cinq corrections, tous traités (spec §7).

Tests : API 958 ✓ (hors `jobs.test.ts` et un cas `socle`, dépendants de l'environnement) · contrats 139 ✓ · i18n 29 ✓ · mobile 175 ✓.

Après le merge :
- `prisma migrate deploy` (migration `20261014100000_f1_15_achat_immediat`) ;
- `pnpm db:seed` (nouveau réglage) ;
- déployer l'API avant le mobile (nouveaux champs de la fiche).

Ouvert : l'interrupteur « achat depuis la fiche » dans l'écran de la vendeuse (F1.18) ; libellés malgaches à relire.

Closes #69 · Closes #70 · Closes #71 · Closes #72 · Closes #73 · Closes #74

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01BfSgWbNDsYh3iixhSzzr1o
