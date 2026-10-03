#!/usr/bin/env bash
# Publie F0.10 (issues #546 à #550) : cinq commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f010/ :
#   bash livraison-claude/f010/publier-f010.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f010

# F0.10 est posé sur F0.9 : le publier d'abord si ce n'est pas fait.
F09="541-f09-economie-donnees"
if ! git log --oneline -200 | grep -q "(#545)"; then
  if git show-ref --quiet "refs/heads/$F09"; then git switch "$F09"
  else bash livraison-claude/f09/publier-f09.sh; fi
fi

BRANCHE="546-f010-invite"
git switch -c "$BRANCHE"
git am --3way "$ICI"/0*.patch
git log --oneline -6
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F0.10 — consultation en invité (#546 à #550)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
