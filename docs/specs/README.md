# Spécifications de fonctionnalité

Une fonctionnalité du plan (`plan/EPxx-*.md`) commence par une étape de
**conception** dont le livrable vit ici. Le mini-plan reste une vue d'ensemble
de quelques dizaines de lignes ; la spécification est ce qu'on lit avant de
toucher au code.

## Deux fichiers, deux lecteurs

| Fichier | Qui le lit | Ce qu'il contient |
|---|---|---|
| `Fxx.y-<sujet>-fonctionnel.md` | produit, recette, développement | parcours par persona, cas d'échec, règles de gestion, libellés, critères d'acceptation |
| `Fxx.y-<sujet>-technique.md` | développement, exploitation | décisions et leurs contreparties, invariants, modèle de données, contrat d'API, concurrence, plan de test, hors périmètre |

La séparation n'est pas cosmétique : le document technique vieillit à chaque
livraison, le fonctionnel survit aux refontes. Les mélanger condamne le second à
être relu comme le premier, c'est-à-dire jamais.

## Ce qu'une spécification doit toujours porter

- **Les décisions avec leur contrepartie.** Une décision sans ce qu'elle coûte
  est rouverte tous les six mois. Écrire *ce qu'on perd* est ce qui clôt le débat.
- **Les variantes écartées**, nommées et motivées — sinon elles reviennent.
- **Les points de contention encore ouverts.** Une section vide est un mensonge.
- **Les documents rendus faux** par la spécification, listés un par un. Sans cette
  liste, ils restent faux.

## Index

| Fonctionnalité | Fonctionnel | Technique |
|---|---|---|
| F0.2 — Connexion, session longue, multi-appareil | [`F0.2-session-fonctionnel.md`](F0.2-session-fonctionnel.md) | [`F0.2-session-technique.md`](F0.2-session-technique.md) |
| F0.6 — Vérification boutique (KYC) | [`F0.6-verification-fonctionnel.md`](F0.6-verification-fonctionnel.md) | [`F0.6-verification-technique.md`](F0.6-verification-technique.md) |
| F0.7 — Badge boutique vérifiée | [`F0.7-badge-fonctionnel.md`](F0.7-badge-fonctionnel.md) | [`F0.7-badge-technique.md`](F0.7-badge-technique.md) |
