#!/usr/bin/env bash
# Publie F1.15 (issues #69 à #74) : six commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f115/ :
#   bash livraison-claude/f115/publier-f115.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f115

# F1.15 est posé sur F1.11 : le publier d'abord si ce n'est pas fait.
F111="63-f111-vitrine"
if ! git log --oneline -200 | grep -q "(#68)"; then
  if git show-ref --quiet "refs/heads/$F111"; then git switch "$F111"
  else bash livraison-claude/f111/publier-f111.sh; fi
fi

BRANCHE="69-f115-achat-immediat"
git switch -c "$BRANCHE"
git am --3way "$ICI"/0*.patch
git log --oneline -6
# Aucune dépendance nouvelle ; pnpm install par sûreté. Migration : pnpm exec prisma migrate deploy ; réglage : pnpm db:seed
pnpm install
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F1.15 — achat immédiat depuis la fiche (#69 à #74)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
