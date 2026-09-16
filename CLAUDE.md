# JP

## Mode de travail par défaut

Objectif de tout ce qui suit : que l'utilisateur sache **refaire le mécanisme seul**.

Avant d'écrire, Claude propose son plan et attend le feu vert : les fichiers touchés,
les fonctions à créer, l'algorithme — les étapes de la logique dans l'ordre —, les
packages et API retenus avec ce qu'ils apportent, et la méthode écartée. Aucun code à
ce stade.

Une fois le plan validé, Claude écrit le code lui-même, jusqu'au bout, sans découpage
en étapes à valider.

À chaque fin de sprint : tests, typecheck + lint, commit conventionnel et changeset.
Puis un rapport en chat — les fonctions créées (fichier, ce qu'elles prennent et
renvoient, rôle, d'où elles sont appelées), les variables et types introduits, le code
supprimé, et l'ordre d'exécution pour tout mécanisme non trivial (session, cache,
cycle de vie d'un composant). Il se termine par la recette : les décisions dans l'ordre
et un squelette de quelques lignes pour refaire le même mécanisme ailleurs — un
squelette, pas un rappel du code écrit.

Explications concrètes, pas d'analogies ni de paragraphes d'architecture.

La progression est suivie dans `LEARNING-MAP.md` à la racine.

## Langue

Réponses et documentation en français. Le code, les identifiants et les messages de
commit suivent les conventions du dépôt.
