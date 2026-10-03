#!/usr/bin/env bash
# Publie F3.5 (issues #153 à #156) : quatre commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f35/ :
#   bash livraison-claude/f35/publier-f35.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f35

# F3.5 est posé sur F3.3 : le publier d'abord si ce n'est pas fait.
F33="143-f33-adresses"
if ! git log --oneline -200 | grep -q "(#147)"; then
  if git show-ref --quiet "refs/heads/$F33"; then git switch "$F33"
  else bash livraison-claude/f33/publier-f33.sh; fi
fi

BRANCHE="153-f35-frais-zone"
git switch -c "$BRANCHE"
git am --3way "$ICI"/0*.patch
git log --oneline -4
# Aucune dépendance nouvelle ; pnpm install par sûreté. Migration (sème aussi les zones) : pnpm exec prisma migrate deploy, puis pnpm db:seed
pnpm install
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F3.5 — frais de livraison par zone (#153 à #156)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
