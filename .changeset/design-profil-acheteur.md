---
---

# F0.5 — design : le profil acheteur

Issue #533. `docs/design/F0.5-profil.md` : un écran en sections, ses quatre
états, les contrastes calculés, l'accessibilité, la microcopie FR/MG et le
prompt Stitch corrigé.

- **Grilles de cases** pour les tailles plutôt que des listes déroulantes ;
  toucher à nouveau retire le choix.
- **Cinq silhouettes**, budget en **cinq tranches** par pièce, styles en
  pastilles, **douze couleurs nommées**.
- **Six échantillons sur douze sont sous 3:1** contre le fond : un anneau
  `textSecondary` (7,73:1) sur tous ; la coche prend la couleur qui contraste.
- Un bouton « Enregistrer » collé en bas plutôt qu'une sauvegarde à chaque
  appui : le contrat est un `PUT` qui remplace tout.
