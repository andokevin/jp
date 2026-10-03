## F0.7 — Badge « Boutique vérifiée »

Closes #18 · Closes #19 · Closes #20 · Closes #21 · Closes #22

Un commit par issue, dans l'ordre : conception → squelette → design → backend → frontend, plus un correctif de plateforme trouvé en route.

| Commit | Issue | Livre |
|---|---|---|
| `docs(spec)` | #18 | `docs/specs/F0.7-badge.md` — le badge ne dit que ce que F0.6 vérifie |
| `chore(squelette)` | #19 | fichiers, signatures, `it.todo` |
| `docs(design)` | #20 | `docs/design/F0.7-badge.md` — tailles, contrastes calculés, feuille, microcopie |
| `feat(api)` | #21 | `ShopSummary`, `resumeBoutique`, test transverse sur tout `@jp/contracts` |
| `feat(clients)` | #22 | `verifiedBadge()` (`@jp/ui`), badge mobile et web, feuille explicative |
| `fix(plateforme)` | — | `TimeZone=UTC` imposé aux connexions Prisma (3 h d'écart sur un serveur à l'heure malgache) |

### Écarts au mini-plan (détail : spec §7)
- La phrase « Identité et compte mobile money vérifiés » est **abandonnée parce que fausse** : le titulaire est déclaré, pas vérifié.
- Plus de `typeVendeur` (DP-01), pas de pastille « Non vérifié ».
- Le composant n'est pas dans `packages/ui` : ce paquet décrit, chaque application rend.

### Revue
Agent reviewer, deux tours : 7 « à corriger », puis 2, tous traités.

### À trancher
Libellé malgache « Fivarotana voamarina » (retenu) contre « Mpivarotra azo antoka » (CDC R-Z2).

---
🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01BfSgWbNDsYh3iixhSzzr1o
