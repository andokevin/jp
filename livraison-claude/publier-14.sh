#!/usr/bin/env bash
# Publie l'issue #14 : commit, push, pull request. La fusion est faite par
# .github/workflows/automerge.yml (toutes les heures) dès que la CI est verte.
# Usage, depuis la racine du dépôt :  bash livraison-claude/publier-14.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

BRANCHE="14-f06-bdd-vérification-boutique-kyc"
[ "$(git branch --show-current)" = "$BRANCHE" ] || git switch "$BRANCHE"

# Les définitions d'agents ne peuvent pas être écrites dans .claude/ à distance :
# elles arrivent dans livraison-claude/agents/ et sont rangées ici.
mkdir -p .claude/agents
cp -n livraison-claude/agents/*.md .claude/agents/

git add \
  .gitignore \
  .changeset/bdd-verification-tentatives.md \
  .claude/agents \
  apps/api/test/attributs.test.ts \
  apps/api/test/verification-schema.test.ts \
  docs/JP_CONCEPTION_BDD.md \
  docs/JP_DICTIONNAIRE_DONNEES.md \
  docs/specs/F0.6-verification-technique.md \
  pnpm-lock.yaml \
  prisma/schema.prisma \
  prisma/migrations/20260926120000_f0_6_verification_tentatives

echo "— Fichiers du commit :"; git diff --cached --stat
git commit -F livraison-claude/14-commit.txt
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "feat(bdd): F0.6 — tentatives de vérification et empreinte d'identité (#14)" \
    --body-file livraison-claude/14-pr.md
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
  echo "et colle le contenu de livraison-claude/14-pr.md comme description."
fi
