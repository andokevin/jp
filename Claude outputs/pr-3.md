## F0.10 — Consultation en invité

Closes #546 · Closes #547 · Closes #548 · Closes #549 · Closes #550

| Commit | Issue | Livre |
|---|---|---|
| `docs(spec)` | #546 | `docs/specs/F0.10-invite.md` — rien de créé à la consultation, session invitée au premier « Je prends », liste blanche, rattachement à la connexion |
| `feat(bdd)` | #547 | table `guest_session` (empreinte du jeton, 24 h, rattachement), clé étrangère depuis `reservation.guest_session_id`, `UPDATE` du rôle applicatif limité au rattachement |
| `docs(design)` | #548 | accueil invité, bandeau « Vos achats sont protégés par JP · Créer mon compte », lien « Retour » / « Continuer sans compte », ligne sous « Je prends » |
| `feat(api)` | #549 | toute route exige un compte sauf `PUBLIQUE` / `INVITE` (garde unique dans `onRequest`, liste figée par un test) ; `POST /invites` ; `guestToken` dans `otp/verifier` et `connexion` |
| `feat(clients)` | #550 | logique invitée partagée (`@jp/identite`), ouverture sur l'accueil invité sans session, jeton joint au code puis oublié, reprise exacte du parcours si la réservation a été reprise |

### Changement de comportement à connaître
Les routes qui n'appelaient pas `exigerIdentite` étaient publiques. Elles exigent désormais un compte, sauf les 7 ouvertes explicitement : `otp/emettre`, `otp/verifier`, `connexion`, `rafraichir`, `POST /invites`, le webhook Didit et `/sante`.

### Revue
L'agent reviewer n'a relevé aucun point bloquant. Il a relevé 6 points « à corriger », tous traités :
- débit adapté au partage d'adresse des opérateurs mobiles (CGNAT) ;
- l'application ne s'ouvre plus sur l'écran de connexion ;
- jeton oublié dès le code vérifié ;
- reprise du parcours seulement si une réservation a été reprise ;
- secrets retirés des journaux.

### Hors périmètre, signalé
- `executerUneSeuleFois` garde 24 h en clair la réponse de `/identite/otp/verifier`, jetons de session compris. C'est antérieur à cette PR (F0.1) ; une issue dédiée est à ouvrir.
- `trustProxy: true` : le nombre de proxys de confiance est à fixer au déploiement.

### À faire relire
Malagasy : « fividiananao », « fandefasana mivantana », « voatahiry ».

---
🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01BfSgWbNDsYh3iixhSzzr1o
