## F0.16 — Téléphone en contact de livraison

Closes #563 · Closes #564 · Closes #565 · Closes #566 · Closes #567 · Closes #568

| Commit | Issue | Livre |
|---|---|---|
| `docs(spec)` | #563 | `docs/specs/F0.16-telephone.md` — demandé à la première livraison, vérifié par SMS, jamais bloquant |
| `chore(squelette)` | #564 | contrat `phone` avec `normaliserTelephone` / `versE164`, signatures du SMS |
| `feat(bdd)` | #565 | un seul format de numéro (national) tenu par la base, pas de vérification sans numéro ; sauvegarde des numéros illisibles |
| `docs(design)` | #566 | champ avec masque, code en ligne, « Continuer sans vérifier » à 60 s |
| `feat(api)` | #567 | `/moi/telephone`, `/moi/telephone/verifier` ; `notification/sms.ts` (fournisseur injecté, coût journalisé) ; `telephoneVerifie` pour l'expédition |
| `feat(clients)` | #568 | `ChampTelephone` (features/livraison) et écran provisoire « Mon téléphone » |

### Comportement
- Aucun numéro à l'inscription. Donné plus tard, il est normalisé (`034 12 345 67`, `+261…` → `0341234567`) et un code part par SMS.
- Un SMS qui n'arrive pas, ou qui ne peut pas partir, ne bloque rien : « Continuer sans vérifier » à 60 s (tout de suite si l'envoi a échoué), numéro gardé non vérifié.
- Un numéro déjà vérifié ne coûte aucun SMS ; un autre numéro — par ici ou par le profil — perd la vérification.
- 3 SMS par jour et par numéro, tous comptes confondus ; au-delà, le numéro est enregistré sans SMS.

### Revue
L'agent reviewer a relevé 2 bloquants et 6 « à corriger », tous traités (spec §8). **Bloquants** : la suppression d'un compte au numéro vérifié échouait sur le nouveau CHECK ; « Continuer sans vérifier » n'apparaissait pas quand le premier SMS échouait.

### Tests
- API : `telephone.test.ts` (14), `telephone-schema.test.ts` (7). Suite complète : 818 réussis ; seuls les deux échecs connus dus à l'environnement restent.
- `@jp/contracts` : 105. `@jp/identite` : 377. Mobile : 108.
- typecheck, lint, format, archi, contrat : verts.

### Points ouverts
- Aucun fournisseur SMS réel : ses identifiants seront demandés au branchement. En production, l'API l'annonce au démarrage.
- La commande (F3.3) intégrera `ChampTelephone` et `telephoneVerifie` ; l'écran « Mon téléphone » disparaîtra alors.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01BfSgWbNDsYh3iixhSzzr1o
