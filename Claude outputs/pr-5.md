## F1.10 — Réservation temporaire du stock

Spec : `docs/specs/F1.10-reservation.md` · design : `docs/design/F1.10-reservation.md`. Posée sur F1.7.

- **RB1, jamais de survente** — une réservation active n'est posée que sous `SELECT … FOR UPDATE` de la variante ; le `CHECK` réservé ≤ stock reste le dernier filet. Éprouvé à 50 demandes parallèles, inter-canaux (direct / catalogue) et sur une suite concurrente aléatoire.
- **Routes** (`INVITE` : compte ou session invitée) — `POST /reservations` (idempotente : 201 active, 202 en file, 200 celle qui existait, 409 `STOCK_INSUFFISANT`), `GET` et `DELETE /reservations/:id`.
- **File d'attente** — servie dans l'ordre à chaque libération : expiration, annulation (active ou en file), entrée ou baisse de stock ; une tête qui ne tiendra jamais est annulée ; une demande en file de plus de 2 h est abandonnée.
- **Expiration** — travail toutes les 5 s (une transaction par variante, `SKIP LOCKED`) et à la lecture ; porteurs prévenus (« expirée », « c'est pour vous »).
- **Suspension** (attente de paiement) — fige le temps, plafonnée à 15 min ; une réservation en paiement ne s'annule pas. `consommer` (pour F4) : stock et réservé baissent, mouvement `sale`.
- **Mobile** (`features/achat`, partagé direct et catalogue) — client compte-ou-invitée, minuteur calé sur le `remainingS` du serveur (horloge monotone), relecture périodique, à l'échéance et au retour au premier plan ; cartes de file et d'expiration. Posé sur la fiche par F1.15.

Revue (agent `reviewer`) : un bloquant (file non servie hors expiration d'une active) et onze corrections, toutes traitées (spec §7).

Tests : API 929 ✓ (hors `jobs.test.ts` et un cas `socle`, dépendants de l'environnement) · contrats 133 ✓ · i18n 29 ✓ · mobile 150 ✓.

Après le merge : `prisma migrate deploy` (migration `20261012100000_f1_10_reservation`). Réglages nouveaux (défauts sans seed) : `duree_max_suspension_s`, `duree_max_file_s`.

Ouvert : les durées (30 / 10 min) et les plafonds sont des hypothèses à confronter au temps réel d'un paiement MVola ; libellés malgaches à relire.

Closes #57 · Closes #58 · Closes #59 · Closes #60 · Closes #61 · Closes #62

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01BfSgWbNDsYh3iixhSzzr1o
