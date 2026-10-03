## F1.18 — Fiche enrichie : état, mesures réelles, photos

Spec : `docs/specs/F1.18-fiche-enrichie.md` · design : `docs/design/F1.18-fiche-enrichie.md`. Posée sur F1.15.

- **État en quatre valeurs** (facultatif) : neuf avec étiquette, très bon, bon, correct.
- **Mesures réelles, par gabarit de catégorie** — haut, bas, enfant, chaussures ; aucune pour les accessoires et la beauté. Les bornes vivent dans `@jp/contracts/measure.ts`, et c'est la même fonction qui valide sur le serveur et pendant la saisie. Une valeur hors bornes est refusée en 400 `MESURES_INVALIDES`, avec chaque point fautif nommé. Changer de catégorie revalide les mesures en place.
- **Base** : les colonnes existaient ; F1.18 y ajoute
  - un `CHECK` sur la forme (jsonpath en mode `strict`) ;
  - un déclencheur qui tient `has_measurements`, le marqueur « mesuré ».
- **Moins de 3 photos** : `publishWarnings: ['few_photos']`, un avertissement qui ne bloque pas la publication.
- **Comparaison au profil calculée sur l'appareil**, avec la fonction du contrat. La fiche publique est en cache partagé : elle reste la même pour tout le monde, et les mesures de l'acheteuse ne quittent pas son téléphone. Aucune comparaison pour un vêtement d'enfant.
- **Mobile, côté vendeuse** :
  - cartes d'état ;
  - mesures avec un dessin numéroté, et refus à la frappe des valeurs hors bornes ;
  - interrupteur « achetable depuis la fiche ».
- **Mobile, côté acheteuse** : bloc « Mesures » dépliable avec sa bande de comparaison, et puce « Mesuré » dans la grille.

Revue (agent `reviewer`) : aucun bloquant, quatre corrections (spec §7).

Tests : API 974 ✓ (hors `jobs.test.ts`, un cas `socle`, et `changement-email` B2, instable par intermittence et sans lien avec cette PR) · contrats 152 ✓ · i18n 29 ✓ · mobile 181 ✓.

Après le merge : `prisma migrate deploy` (migration `20261015100000_f1_18_fiche_enrichie`). Déployer l'API avant le mobile.

Ouvert :
- les seuils de comparaison (−2 / +10 cm) sont des hypothèses, à confronter aux litiges de taille ;
- libellés malgaches à relire.

Closes #81 · Closes #82 · Closes #83 · Closes #84 · Closes #85 · Closes #86

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01BfSgWbNDsYh3iixhSzzr1o
