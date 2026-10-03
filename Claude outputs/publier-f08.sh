#!/usr/bin/env bash
# Publie F0.8 (issues #536 à #540) : cinq commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f08/ :
#   bash livraison-claude/f08/publier-f08.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f08

# F0.8 est posé sur F0.5 : le publier d'abord si ce n'est pas fait.
F05="531-f05-profil-acheteur"
if ! git log --oneline -200 | grep -q "(#535)"; then
  if git show-ref --quiet "refs/heads/$F05"; then git switch "$F05"
  else bash livraison-claude/f05/publier-f05.sh; fi
fi

BRANCHE="536-f08-langue"
git switch -c "$BRANCHE"
git am --3way "$ICI"/0*.patch
git log --oneline -6
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F0.8 — choix de la langue malgache / français (#536 à #540)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
