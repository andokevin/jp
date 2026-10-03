#!/usr/bin/env bash
# Publie F0.15 (issues #557 à #562) : six commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f015/ :
#   bash livraison-claude/f015/publier-f015.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f015

# F0.15 est posé sur F0.13 : le publier d'abord si ce n'est pas fait.
F013="551-f013-google"
if ! git log --oneline -200 | grep -q "(#556)"; then
  if git show-ref --quiet "refs/heads/$F013"; then git switch "$F013"
  else bash livraison-claude/f013/publier-f013.sh; fi
fi

BRANCHE="557-f015-changement-email"
git switch -c "$BRANCHE"
git am --3way "$ICI"/0*.patch
git log --oneline -6
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F0.15 — changement d’adresse email (#557 à #562)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
