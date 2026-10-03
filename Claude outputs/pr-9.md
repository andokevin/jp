## F1.19 — Vitrine « catalogue d'abord »

Spec : `docs/specs/F1.19-vitrine-catalogue-dabord.md` · design : `docs/design/F1.19-vitrine-catalogue-dabord.md`. Posée sur F1.18.

- **Le catalogue n'attend jamais le direct (R-H7)** : un direct en cours s'affiche en bandeau entre l'en-tête et les onglets, et la grille reste visible. Un direct prévu s'affiche en carte « Prochain direct — demain 18:00 ».
  - Un direct resté « en cours » depuis plus de 12 h n'est plus affiché : on le considère comme oublié.
- **Vitrine vide jamais blanche** : elle montre le prochain direct, ou à défaut « Revenez bientôt » avec le partage de la boutique.
- **Mes ventes (R-H2)** : `GET /boutique/tableau-de-bord` donne, sur 30 jours et par origine, le nombre de commandes payées (ou plus avancées) et le chiffre d'affaires, remise de ligne déduite. La part réalisée hors direct s'affiche en tête de l'écran boutique.
- **Aperçu de lien** : `GET /b/:ref` et `GET /a/:id` renvoient une page HTML Open Graph, avec échappement, CSP stricte et 5 min de cache.
  - Le partage a désormais une seule source de vérité, `@jp/contracts/share.ts`. L'API, `apps/web` et le mobile l'utilisent tous les trois.
  - La vitrine se partage en `/b/:slug` ; `apps/web` déclarait jusqu'ici `/v/`.
- Le pied de liste de la grille (F1.11 : « Réessayer » quand la page suivante ne charge pas) n'avait jamais été posé ; il est rétabli.

Revue (agent `reviewer`) : aucun bloquant, quatre corrections (spec §7).

Tests : API 986 ✓ (hors `jobs.test.ts` et un cas `socle`, qui dépendent de l'environnement) · contrats 158 ✓ · web 35 ✓ · mobile 186 ✓.

Aucune migration. **Au déploiement**, `jp.mg/b/*` et `jp.mg/a/*` doivent être servis par l'API (proxy ou redirection) : Facebook relit `og:url`.

Hors tranche 1 : promotions, événements, « Suivre ». Libellés malgaches à relire.

Closes #87 · Closes #88 · Closes #89 · Closes #90 · Closes #91 · Closes #92

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01BfSgWbNDsYh3iixhSzzr1o
