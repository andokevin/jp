#!/usr/bin/env bash
# Publie F1.18 (issues #81 à #86) : six commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f118/ :
#   bash livraison-claude/f118/publier-f118.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f118

# F1.18 est posé sur F1.15 : le publier d'abord si ce n'est pas fait.
F115="69-f115-achat-immediat"
if ! git log --oneline -200 | grep -q "(#74)"; then
  if git show-ref --quiet "refs/heads/$F115"; then git switch "$F115"
  else bash livraison-claude/f115/publier-f115.sh; fi
fi

BRANCHE="81-f118-fiche-enrichie"
git switch -c "$BRANCHE"
git am --3way "$ICI"/0*.patch
git log --oneline -6
# Aucune dépendance nouvelle ; pnpm install par sûreté. Migration : pnpm exec prisma migrate deploy
pnpm install
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F1.18 — fiche enrichie : état, mesures, photos (#81 à #86)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
