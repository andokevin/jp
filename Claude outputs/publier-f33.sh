#!/usr/bin/env bash
# Publie F3.3 (issues #143 à #147) : cinq commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f33/ :
#   bash livraison-claude/f33/publier-f33.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f33

# F3.3 est posé sur F1.19 : le publier d'abord si ce n'est pas fait.
F119="87-f119-vitrine-catalogue"
if ! git log --oneline -200 | grep -q "(#92)"; then
  if git show-ref --quiet "refs/heads/$F119"; then git switch "$F119"
  else bash livraison-claude/f119/publier-f119.sh; fi
fi

BRANCHE="143-f33-adresses"
git switch -c "$BRANCHE"
git am --3way "$ICI"/0*.patch
git log --oneline -5
# Aucune dépendance nouvelle ; pnpm install par sûreté. Migration : pnpm exec prisma migrate deploy
pnpm install
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F3.3 — carnet d’adresses de livraison (#143 à #147)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
