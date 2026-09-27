---
---

# F0.11 — squelette : désactivation et suppression de compte

Issue #24. Fichiers et signatures, sans logique.

| Fichier | Rôle |
|---|---|
| `packages/contracts/src/account.ts` | le contrat complet : états, blocages, conséquences, mots de confirmation, chemins |
| `apps/api/src/modules/identite/compte.ts` | le service : état, désactiver, réactiver, demander, annuler, anonymiser |
| `apps/api/src/jobs/suppression-compte.ts` | la file du balayage quotidien |
| `packages/identite/src/account-flow.ts` | la logique partagée du parcours |
| `apps/mobile/src/features/reglages/` | les trois écrans : compte, désactivation, suppression |

**Pourquoi `modules/identite/compte.ts` et non `suppression.ts`** (mini-plan) :
le fichier porte les deux gestes, désactiver et supprimer ; le nommer d'après un
seul inviterait à ranger l'autre ailleurs.
