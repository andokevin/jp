#!/usr/bin/env bash
# Publie F0.14 (issues #29 à #34) : six commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f014/ :
#   bash livraison-claude/f014/publier-f014.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f014

# F0.14 est posé sur F0.12 : le publier d'abord si ce n'est pas fait.
F012="1087-f012-blocage"
if ! git log --oneline -200 | grep -q "(#1090)"; then
  if git show-ref --quiet "refs/heads/$F012"; then git switch "$F012"
  else bash livraison-claude/f012/publier-f012.sh; fi
fi

BRANCHE="29-f014-debit-otp"
git switch -c "$BRANCHE"
git am --3way "$ICI"/0*.patch
git log --oneline -6
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F0.14 — renvoi de code, débit, anti-énumération (#29 à #34)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
