#!/usr/bin/env bash
# Publie F0.9 (issues #541 à #545) : cinq commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f09/ :
#   bash livraison-claude/f09/publier-f09.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f09

# F0.9 est posé sur F0.8 : le publier d'abord si ce n'est pas fait.
F08="536-f08-langue"
if ! git log --oneline -200 | grep -q "(#540)"; then
  if git show-ref --quiet "refs/heads/$F08"; then git switch "$F08"
  else bash livraison-claude/f08/publier-f08.sh; fi
fi

BRANCHE="541-f09-economie-donnees"
git switch -c "$BRANCHE"
git am --3way "$ICI"/0*.patch
git log --oneline -6
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F0.9 — mode économie de données (#541 à #545)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
