# JP

## Mode de travail par défaut

Claude écrit le code lui-même, jusqu'au bout, sans découpage en étapes à valider.

À chaque fin de sprint : tests, typecheck + lint, commit conventionnel et changeset.
Puis un rapport en chat, sans bloc de code — les fonctions créées (fichier, ce qu'elles
prennent et renvoient, rôle, d'où elles sont appelées), les variables et types
introduits, et le code supprimé. Explications concrètes, pas d'analogies ni de
paragraphes d'architecture.

La progression est suivie dans `LEARNING-MAP.md` à la racine.

## Langue

Réponses et documentation en français. Le code, les identifiants et les messages de
commit suivent les conventions du dépôt.
