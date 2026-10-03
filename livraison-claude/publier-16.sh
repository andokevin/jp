#!/usr/bin/env bash
# Publie l'issue #16 : commit, push, pull request. Fusion par automerge.yml dès la CI verte.
# Usage, depuis la racine du dépôt :  bash livraison-claude/publier-16.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

# #16 repose sur les tables de #14 : publier #14 d'abord si ce n'est pas fait.
if ! git log --oneline -50 | grep -q "(#14)"; then
  echo "— #14 n'est pas encore commitée : publication de #14 d'abord."
  bash livraison-claude/publier-14.sh
fi

BRANCHE="16-f06-backend-vérification-boutique-kyc"
if git show-ref --quiet "refs/heads/$BRANCHE"; then git switch "$BRANCHE"; else git switch -c "$BRANCHE"; fi

git add \
  .changeset/backend-verification-boutique.md \
  .env.example \
  apps/api/package.json \
  apps/api/src/jobs/index.ts \
  apps/api/src/jobs/verification.ts \
  apps/api/src/main.ts \
  apps/api/src/modules/identite/accesDocument.ts \
  apps/api/src/modules/identite/erreurs.ts \
  apps/api/src/modules/identite/events.ts \
  apps/api/src/modules/identite/index.ts \
  apps/api/src/modules/identite/prestataire/didit.test.ts \
  apps/api/src/modules/identite/prestataire/didit.ts \
  apps/api/src/modules/identite/repository.ts \
  apps/api/src/modules/identite/routes.ts \
  apps/api/src/modules/identite/verification.test.ts \
  apps/api/src/modules/identite/verification.ts \
  apps/api/src/modules/identite/webhook-didit.test.ts \
  apps/api/src/modules/identite/webhook-didit.ts \
  apps/api/src/observabilite/index.ts \
  apps/api/src/plateforme/config.ts \
  apps/api/src/travailleurs.ts \
  apps/api/test/config.test.ts \
  apps/api/test/jobs-verification.test.ts \
  apps/api/test/jobs.test.ts \
  apps/api/test/verification-routes.test.ts \
  apps/api/test/verification-service.test.ts \
  docs/specs/F0.6-verification-technique.md \
  packages/i18n/src/messages.ts \
  docs/ARCHITECTURE.md \
  apps/api/src/jobs/reference.ts

echo "— Fichiers du commit :"; git diff --cached --stat
git commit -F livraison-claude/16-commit.txt
git push -u origin "$BRANCHE"

if command -v gh >/dev/null; then
  gh pr create --base master --head "$BRANCHE" \
    --title "feat(api): F0.6 — backend de la vérification boutique chez Didit (#16)" \
    --body-file livraison-claude/16-pr.md
else
  echo "gh absent : ouvre la PR ici → https://github.com/andokevin/jp/compare/master...$BRANCHE"
  echo "et colle le contenu de livraison-claude/16-pr.md comme description."
fi
