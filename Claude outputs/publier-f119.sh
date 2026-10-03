#!/usr/bin/env bash
# Publie F1.19 (issues #87 à #92) : six commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f119/ :
#   bash livraison-claude/f119/publier-f119.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f119

# F1.19 est posé sur F1.18 : le publier d'abord si ce n'est pas fait.
F118="81-f118-fiche-enrichie"
if ! git log --oneline -200 | grep -q "(#86)"; then
  if git show-ref --quiet "refs/heads/$F118"; then git switch "$F118"
  else bash livraison-claude/f118/publier-f118.sh; fi
fi

BRANCHE="87-f119-vitrine-catalogue"
git switch -c "$BRANCHE"
git am --3way "$ICI"/0*.patch
git log --oneline -6
# Aucune dépendance nouvelle ; pnpm install par sûreté. Aucune migration.
pnpm install
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F1.19 — vitrine « catalogue d’abord » (#87 à #92)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
