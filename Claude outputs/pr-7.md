## F3.5 — Frais de livraison par zone

Spec : `docs/specs/F3.5-frais-par-zone.md` (l'écran de la vendeuse y est décrit, §6). Posée sur F3.3.

- **Zones de référence (RZ-1)** : Tana centre, Tana périphérie, et un repli « Autres quartiers et villes ». Elles vivent dans `@jp/contracts/shipping` ; la migration les sème, le seed les tient à jour. L'application les lit sans pouvoir les écrire.
- **Le quartier se rapproche sans contrainte (RZ-2)** : normalisé (minuscules, sans accents, sans espace ni ponctuation), comparé par `@>` sur jsonb ; un inconnu tombe dans le repli.
- **La boutique fixe ses frais (DP-04, RZ-3)** : `GET|PUT /boutique/tarifs-livraison`, de 0 (offerte) à 500 000 Ar ; sans tarif, elle ne livre pas dans la zone.
- **Calcul serveur (RZ-4, P4)** : `GET /livraison/frais?shopId=&addressId=` rend un montant et un délai, ou `deliverable: false` — jamais un frais à découvrir. L'adresse d'un autre : 404 ; la réponse ne cite que la zone (R-L8).
- **Mobile** : écran « Frais de livraison » dans la boutique ; `ClientLivraison.frais` prêt pour le récapitulatif (F3.2).

Revue (agent `reviewer`) : aucun bloquant, cinq corrections (spec §8), dont la semence des zones par la migration.

Tests : API 1026 ✓ (hors `jobs.test.ts` et un cas `socle`, qui dépendent de l'environnement) · contrats 184 ✓ · web 35 ✓ · mobile 205 ✓.

**Migration** `20261017100000_f3_5_frais_zone` : `pnpm exec prisma migrate deploy` (retour : `down.sql`).

Liste des quartiers : premier jet, à valider par l'équipe. Libellés malgaches à relire.

Closes #153 · Closes #154 · Closes #155 · Closes #156

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01BfSgWbNDsYh3iixhSzzr1o
