---
---

# F0.11 — design : désactivation et suppression de compte

Issue #26. `docs/design/F0.11-suppression.md` : parcours en quatre écrans,
contrastes calculés, saisie de confirmation, accessibilité, microcopie FR/MG,
prompts Stitch corrigés.

- **Écran de suppression bloqué : ni champ ni bouton destructif** — les blocages
  passent en premier, avec leur action.
- **Saisie de « SUPPRIMER »** plutôt qu'une case à cocher : une case se coche
  par réflexe, un mot se tape en le lisant.
- **Bouton destructif en `danger`, jamais en framboise** (D-22) ; « Annuler la
  suppression » et « Réactiver » sont des actions principales, framboise.
- **L'ambre ne porte jamais de texte** : `warning` sur fond gris n'a que 4,48:1.
- **Jeton nouveau `dangerPressed`** (`#991B1B`, 8,31:1) : un bouton rouge qui
  pâlit à l'appui inverse le retour attendu.
