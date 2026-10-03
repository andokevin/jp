#!/usr/bin/env bash
# Publie F1.11 (issues #63 à #68) : six commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f111/ :
#   bash livraison-claude/f111/publier-f111.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f111

# F1.11 est posé sur F1.10 : le publier d'abord si ce n'est pas fait.
F110="57-f110-reservation"
if ! git log --oneline -200 | grep -q "(#62)"; then
  if git show-ref --quiet "refs/heads/$F110"; then git switch "$F110"
  else bash livraison-claude/f110/publier-f110.sh; fi
fi

BRANCHE="63-f111-vitrine"
git switch -c "$BRANCHE"
git am --3way "$ICI"/0*.patch
git log --oneline -6
# Aucune dépendance nouvelle ; pnpm install par sûreté. Migration : pnpm exec prisma migrate deploy
pnpm install
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F1.11 — vitrine publique de la boutique (#63 à #68)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
