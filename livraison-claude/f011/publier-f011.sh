#!/usr/bin/env bash
# Publie F0.11 (issues #23 à #28) : six commits, une PR.
# Usage, depuis la racine du dépôt, les .patch posés dans livraison-claude/f011/ :
#   bash livraison-claude/f011/publier-f011.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
ICI=livraison-claude/f011

# F0.11 s'appuie sur F0.7 (et son correctif de fuseau) : le publier d'abord.
F07="18-f07-badge-boutique-vérifiée"
if ! git log --oneline -120 | grep -q "imposer TimeZone=UTC"; then
  if git show-ref --quiet "refs/heads/$F07"; then git switch "$F07"
  else bash livraison-claude/f07/publier-f07.sh; fi
fi

BRANCHE="23-f011-suppression-compte"
git switch -c "$BRANCHE"
# `git am` rejoue les commits tels quels : messages, auteurs, un commit par issue.
git am --3way "$ICI"/0*.patch
git log --oneline -8
git push -u origin "$BRANCHE"

# Base : master. Tant que la PR F0.7 n'est pas fusionnée, celle-ci montre aussi
# ses commits ; la fusion automatique (CI verte) les fera disparaître d'eux-mêmes.
if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "F0.11 — désactivation et suppression de compte (#23 à #28)" \
    --body-file "$ICI/pr.md"
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
fi
