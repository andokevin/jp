## F1.11 — Vitrine publique de la boutique

Spec : `docs/specs/F1.11-vitrine.md` · design : `docs/design/F1.11-vitrine.md`. Posée sur F1.10.

- **Routes publiques, sans compte** : `GET /boutiques/:ref/vitrine` (en-tête et première page en une réponse), `…/articles`, `…/avis`, `…/directs`, et `GET /articles/:id` (fiche publique). `:ref` accepte l'identifiant ou le slug. Débit par réseau (/64 en IPv6), `cache-control: public, max-age=30` sur les seules réponses 200.
- **Ce qui est affiché** : le badge, la note moyenne et le nombre d'avis, les abonnés, le délai d'expédition, les ventes honorées. Tant qu'aucune vente n'est honorée, l'en-tête affiche « Nouvelle boutique » au lieu d'un score de 0. Rien de privé ne sort : ni le réservé, ni le statut de vérification, ni le numéro de mobile money.
- **Grille** : seuls les articles en ligne, du plus récemment publié au plus ancien. Le curseur porte la date exacte écrite par la base, à la microseconde, pour qu'aucun article ne soit sauté ou répété d'une page à l'autre. Un curseur forgé renvoie la première page.
- **Fiche publique** : un article en ligne ou masqué (joignable par son lien). Les variantes épuisées restent affichées, barrées (R-A3).
- **Base** : `shop.description` (500 caractères), un slug ne peut jamais avoir la forme d'un uuid, index partiel de la grille.
- **Mobile** : `/b/[ref]` et `/article/[id]` sans session. En-tête, grille à deux colonnes recyclée, onglets chargés au premier appui, dernière visite affichée hors ligne. Côté vendeuse : « Voir ma vitrine », « Partager le lien », « Présentation ».

Revue (agent `reviewer`) : aucun bloquant, sept corrections (spec §7).

Tests : API 948 ✓ (hors `jobs.test.ts`, un cas `socle` dépendant de l'environnement, et `changement-email` B1, instable par intermittence et étranger à F1.11) · contrats 137 ✓ · i18n 29 ✓ · mobile 160 ✓.

Après le merge : `prisma migrate deploy` (migration `20261013100000_f1_11_vitrine`). Déployer l'API avant le mobile (`ShopOwn.description`).

Ouvert : plafond de lecture sur les réseaux mobiles partagés (CGNAT) ; libellés malgaches à relire.

Closes #63 · Closes #64 · Closes #65 · Closes #66 · Closes #67 · Closes #68

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01BfSgWbNDsYh3iixhSzzr1o
