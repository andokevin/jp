---
'@jp/mobile': minor
'@jp/web': minor
'@jp/ui': minor
---

# F0.7 — frontend : badge boutique vérifiée

Le badge est prêt à poser aux huit emplacements. Aucun écran d'emplacement
(fil, fiche produit, panier…) n'existe encore : chaque futur écran
l'importera.

- **Mobile** — `design/BadgeVerifie` : pastille violette, bouclier en
  `react-native-svg`, texte sur une seule ligne (RG-7). Un appui ouvre
  `design/FeuilleBadge`, un `Modal` en bas d'écran qui se ferme par « J'ai
  compris », le voile ou le retour Android. La zone sensible est portée à
  48 dp par `hitSlop`, sans grossir la pastille (`design/badge.ts`, éprouvé
  sans téléphone).
- **Web** — `design/BadgeVerifie` : un vrai `<button>`, 48 px de cible pour une
  pastille fine, `white-space: nowrap`. La feuille devient une fenêtre ancrée
  sous le badge, `role="dialog"`, fermée par Échap ou « J'ai compris ».
- **`@jp/ui`** — `SHIELD_CHECK_ICON` : les chemins du bouclier, lus par les deux
  plateformes. Un seul dessin pour un seul badge.
- L'écran « Ma vérification » (F0.6) utilise le nouveau badge ; l'ancien, un
  « ✓ » en texte, est supprimé.
- Les maquettes Stitch retenues et rejetées sont notées dans le mini-plan.
