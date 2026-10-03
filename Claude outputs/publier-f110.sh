#!/usr/bin/env bash
# Publie F1.10 (issues #57 à #62) : six commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f110/ :
#   bash livraison-claude/f110/publier-f110.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f110

# F1.10 est posé sur F1.7 : le publier d'abord si ce n'est pas fait.
F17="52-f17-etats-article"
if ! git log --oneline -200 | grep -q "(#56)"; then
  if git show-ref --quiet "refs/heads/$F17"; then git switch "$F17"
  else bash livraison-claude/f17/publier-f17.sh; fi
fi

BRANCHE="57-f110-reservation"
git switch -c "$BRANCHE"
git am --3way "$ICI"/0*.patch
git log --oneline -6
# Aucune dépendance nouvelle ; pnpm install par sûreté. Migration : pnpm exec prisma migrate deploy
pnpm install
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F1.10 — réservation temporaire du stock (#57 à #62)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
