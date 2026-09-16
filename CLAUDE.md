# JP

## Mode de travail par défaut

Objectif de tout ce qui suit : que l'utilisateur sache **refaire le mécanisme seul**.

Avant d'écrire, Claude propose son plan et attend le feu vert : les fichiers touchés,
les fonctions à créer, l'algorithme — les étapes de la logique dans l'ordre —, les
packages et API retenus avec ce qu'ils apportent, et la méthode écartée. Aucun code à
ce stade.

Une fois le plan validé, Claude écrit le code lui-même, jusqu'au bout, sans découpage
en étapes à valider.

À chaque fin de sprint : tests, typecheck + lint, changeset, puis commit conventionnel.
Pas de rapport en chat — la compréhension se joue dans le plan, en amont.

Explications concrètes, pas d'analogies ni de paragraphes d'architecture.

La progression est suivie dans `LEARNING-MAP.md` à la racine.

## Langue

Réponses et documentation en français. Le code, les identifiants et les messages de
commit suivent les conventions du dépôt.
