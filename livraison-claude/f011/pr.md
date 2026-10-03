## F0.11 — Désactivation et suppression de compte

Closes #23 · Closes #24 · Closes #25 · Closes #26 · Closes #27 · Closes #28

Un commit par issue : conception → squelette → base de données → design → backend → frontend.

| Commit | Issue | Livre |
|---|---|---|
| `docs(spec)` | #23 | `docs/specs/F0.11-suppression-compte.md` — deux gestes (pause / suppression à 30 jours), blocages, anonymisation table par table |
| `chore(squelette)` | #24 | contrat `account`, fichiers et signatures |
| `feat(bdd)` | #25 | statut `deactivated`, dates, contraintes CHECK et déclencheur qui figent l'anonymat |
| `docs(design)` | #26 | quatre écrans + bandeau, contrastes calculés, microcopie fr/mg, jeton `dangerPressed` |
| `feat(api)` | #27 | cinq routes `/moi/*`, preuve d'identité exigée, balayage nocturne `suppression-compte` |
| `feat(clients)` | #28 | `@jp/identite` (client, machine, hook), écrans mobiles A–D, bandeau, modale de preuve |

### Écarts au mini-plan
- Les blocages « solde non retiré » et « litige ouvert » disparaissent (DP-05, DP-07) ; la cagnotte devient une conséquence (« sera perdue »).
- La preuve d'identité (F0.2, RG-12) est montée par #28 : le frontend F0.2 n'existait pas.

### Revue
Agent reviewer : un bloquant (une preuve refermée pendant l'envoi rejouait la suppression) et trois « à corriger » sur le frontend, tous traités ; défauts backend trouvés par le testeur (compteurs d'abonnés par type, balayage paginé par curseur) corrigés.

### Limites connues
- Pas de test de rendu React Native ni de test du hook (pas de moteur de rendu de test dans le dépôt).
- Bandeau posé sur l'accueil provisoire en attendant les onglets.
- Malgache à faire relire (« tahiry », « Hamelona », `reverify*`).

---
🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01BfSgWbNDsYh3iixhSzzr1o
