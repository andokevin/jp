#!/usr/bin/env bash
# Publie F0.7 (issues #18 à #22) + le correctif de fuseau : six commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f07/ :
#   bash livraison-claude/f07/publier-f07.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f07

# F0.7 s'appuie sur #14 et #16 : les publier d'abord si ce n'est pas fait.
git log --oneline -80 | grep -q "(#16)" || bash livraison-claude/publier-16.sh

BRANCHE="18-f07-badge-boutique-vérifiée"
git switch -c "$BRANCHE"
# `git am` rejoue les commits tels quels : messages, auteurs, un commit par issue.
git am --3way "$ICI"/0*.patch
git log --oneline -7
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F0.7 — badge « Boutique vérifiée » (#18 à #22)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
