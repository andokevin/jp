## F0.8 — Choix de la langue malgache / français

Closes #536 · Closes #537 · Closes #538 · Closes #539 · Closes #540

| Commit | Issue | Livre |
|---|---|---|
| `docs(spec)` | #536 | `docs/specs/F0.8-langue.md` — malgache par défaut, choix sur l'appareil ET le compte, changement à chaud |
| `feat(bdd)` | #537 | `app_user.language` : défaut `mg` |
| `docs(design)` | #538 | écran « Langue », bascule MG / FR sur la connexion mobile |
| `feat(api)` | #539 | `PUT /moi/langue`, façade `langueCompte` |
| `feat(clients)` | #540 | fournisseur de langue à la racine du mobile, écran « Langue », bascules mobile et web mémorisées |

### Deux défauts F0.1 corrigés en route
- L'inscription envoyait `langue` au lieu de `language` : chaque compte naissait dans la langue par défaut.
- L'étape prénom rejouait un code déjà consommé (`OTP_EXPIRE`) : aucun compte ne recevait son prénom. Elle passe par `PATCH /identite/profil`.

### Revue
Agent reviewer : 4 « à corriger » (prénom toujours perdu, « en attente » affiché à tort, envoi rejouable sur le compte d'un autre, `localStorage` pouvant blanchir la page web) et 6 suggestions, toutes traitées.

### À faire relire
Malgache : « rindranasa », « faktiora », « Avereno ».

---
🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01BfSgWbNDsYh3iixhSzzr1o
