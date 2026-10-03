#!/usr/bin/env bash
# Publie F0.12 (issues #1087 à #1090) : quatre commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f012/ :
#   bash livraison-claude/f012/publier-f012.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f012

# F0.12 est posé sur F0.10 : le publier d'abord si ce n'est pas fait.
F010="546-f010-invite"
if ! git log --oneline -200 | grep -q "(#550)"; then
  if git show-ref --quiet "refs/heads/$F010"; then git switch "$F010"
  else bash livraison-claude/f010/publier-f010.sh; fi
fi

BRANCHE="1087-f012-blocage"
git switch -c "$BRANCHE"
git am --3way "$ICI"/0*.patch
git log --oneline -6
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F0.12 — blocage d'un utilisateur (#1087 à #1090)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
