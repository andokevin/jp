#!/usr/bin/env bash
# Publie F0.3 (issues #519 à #524) : six commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f03/ :
#   bash livraison-claude/f03/publier-f03.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f03

# F0.3 est posé sur F0.14 : le publier d'abord si ce n'est pas fait.
F014="29-f014-debit-otp"
if ! git log --oneline -200 | grep -q "(#34)"; then
  if git show-ref --quiet "refs/heads/$F014"; then git switch "$F014"
  else bash livraison-claude/f014/publier-f014.sh; fi
fi

BRANCHE="519-f03-recuperation"
git switch -c "$BRANCHE"
git am --3way "$ICI"/0*.patch
git log --oneline -6
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F0.3 — récupération de compte (#519 à #524)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
