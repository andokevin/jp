# L'API de JP (et ses travailleurs) — une seule image, deux commandes.
#
# Pas d'étape de compilation : l'API tourne sous `tsx`, comme en
# développement, et les paquets partagés (`@jp/contracts`, `@jp/i18n`,
# `@jp/money`) sont lus depuis leurs sources TypeScript. Le client Prisma est
# généré pendant la construction (il ne parle à aucune base à ce moment-là).
#
#   API          : la commande par défaut (CMD)
#   travailleurs : pnpm --filter @jp/api exec tsx src/travailleurs.ts
FROM node:22-bookworm-slim

WORKDIR /app
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN corepack enable

# Les manifestes d'abord : la couche d'installation reste en cache tant que
# les dépendances ne changent pas.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY packages/contracts/package.json packages/contracts/
COPY packages/i18n/package.json packages/i18n/
COPY packages/money/package.json packages/money/
# Seulement l'API, ses paquets et la racine (prisma, tsx) : ni Expo ni le web.
RUN pnpm install --frozen-lockfile --filter "@jp/api..." --filter jp

COPY tsconfig.base.json prisma.config.ts ./
COPY prisma prisma
COPY packages/contracts packages/contracts
COPY packages/i18n packages/i18n
COPY packages/money packages/money
COPY apps/api apps/api

# `prisma generate` lit la configuration, qui exige une adresse : une fausse suffit.
RUN DATABASE_URL=postgresql://construction:construction@localhost:5432/construction \
    pnpm exec prisma generate

ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["pnpm", "--filter", "@jp/api", "exec", "tsx", "src/main.ts"]
