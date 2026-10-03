#!/usr/bin/env bash
# Publie F0.16 (issues #563 à #568) : six commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f016/ :
#   bash livraison-claude/f016/publier-f016.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f016

# F0.16 est posé sur F0.15 : le publier d'abord si ce n'est pas fait.
F015="557-f015-changement-email"
if ! git log --oneline -200 | grep -q "(#562)"; then
  if git show-ref --quiet "refs/heads/$F015"; then git switch "$F015"
  else bash livraison-claude/f015/publier-f015.sh; fi
fi

BRANCHE="563-f016-telephone"
git switch -c "$BRANCHE"
git am --3way "$ICI"/0*.patch
git log --oneline -6
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F0.16 — téléphone en contact de livraison (#563 à #568)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
