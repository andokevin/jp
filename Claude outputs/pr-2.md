## F0.9 — Mode économie de données

Closes #541 · Closes #542 · Closes #543 · Closes #544 · Closes #545

| Commit | Issue | Livre |
|---|---|---|
| `docs(spec)` | #541 | `docs/specs/F0.9-economie-donnees.md` : ce que coupe le mode, qui le propose (réseau lent), où il est mémorisé (appareil + compte) |
| `feat(bdd)` | #542 | `app_user.data_saver BOOLEAN NOT NULL DEFAULT false` |
| `docs(design)` | #543 | réglage « Économie de données », bandeau « Connexion lente » |
| `feat(api)` | #544 | `PUT /moi/economie-donnees`, façade `economieCompte` ; `Vary` fusionné sur toute réponse (langue + économie, sans écraser `Origin` de CORS) |
| `feat(clients)` | #545 | règle `dataSaverPolicy` (ui), logique pure (identite), fournisseur `FournisseurEconomie` à la racine du mobile, bandeau, écran, `ImageAdaptee` |

### Revue
Agent reviewer : 1 bloquant (`Vary: Origin` de CORS écrasé → fusion dans un hook `onSend`) et 5 « à corriger » (PUT en boucle si le stockage local échoue, verrou posé après un `await`, bandeau figé, adaptateurs non réactifs, accessibilité), tous traités.

### Défaut F0.1 corrigé en route
`Accept-Language` absent de `Vary` : un cache intermédiaire pouvait servir la réponse d'une langue à l'autre.

---
🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01BfSgWbNDsYh3iixhSzzr1o
