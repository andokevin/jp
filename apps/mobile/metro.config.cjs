/* eslint-disable no-undef */
/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Metro — ce que le monorepo lui impose d'apprendre.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports, no-undef
const { getDefaultConfig } = require('expo/metro-config');
const path = require('node:path');

const projet = __dirname;
const racine = path.resolve(projet, '../..');

const config = getDefaultConfig(projet);

// ── 1. Voir hors du dossier de l'app ────────────────────────────────────────
// Les paquets @jp/* sont des liens vers packages/. Sans ces lignes, Metro ne
// surveille que apps/mobile et ne les trouve pas.
config.watchFolders = [racine];
config.resolver.nodeModulesPaths = [
  path.resolve(projet, 'node_modules'),
  path.resolve(racine, 'node_modules'),
];

// ── 2. Lire le champ "exports" des paquets ──────────────────────────────────
// C'est lui qui pointe @jp/identite vers ./src/index.ts.
config.resolver.unstable_enablePackageExports = true;

// ── 3. Traduire les imports en .js ──────────────────────────────────────────
// « ../src/features/identite/index.js » → on retire l'extension et on laisse
// Metro chercher la vraie (.ts, .tsx, .js…). En cas d'échec on repasse le nom
// d'origine : un authentique fichier .js doit continuer de marcher.
const resolveurParDefaut = config.resolver.resolveRequest;
config.resolver.resolveRequest = (contexte, nom, plateforme) => {
  if (/^\.{1,2}\//.test(nom) && nom.endsWith('.js')) {
    try {
      return contexte.resolveRequest(contexte, nom.slice(0, -3), plateforme);
    } catch {
      // on continue avec le nom d'origine
    }
  }
  return resolveurParDefaut
    ? resolveurParDefaut(contexte, nom, plateforme)
    : contexte.resolveRequest(contexte, nom, plateforme);
};

// eslint-disable-next-line no-undef
module.exports = config;
