/**
 * `pnpm db:demo` — sème la démonstration (voir `demo-donnees.ts`).
 *
 * À lancer après `pnpm db:seed`, l'API arrêtée ou non : les photos sont
 * écrites dans le même stockage que celui de l'API (`MEDIAS_*`).
 */
import { configStockage } from '../plateforme/config.js';
import { db, fermerDb } from '../plateforme/db.js';
import { stockageDisque, stockageObjet } from '../plateforme/stockage.js';
import { DEMO, semerDemo } from './demo-donnees.js';

const dire = (x = '') => process.stdout.write(`${x}\n`);

async function main(): Promise<void> {
  if (process.env['NODE_ENV'] === 'production') {
    console.error('✗ La démonstration ne se sème pas en production : ses comptes sont fictifs.');
    process.exitCode = 1;
    return;
  }
  const medias = configStockage(process.env);
  const stockage = medias.mode === 'objet' ? stockageObjet(medias) : stockageDisque(medias);
  const bilan = await semerDemo(db(), stockage);
  dire(
    `✓ démonstration : ${bilan.boutiquesCreees} boutique(s) créée(s), ${bilan.articles} article(s) en ligne, ${bilan.boutiquesInchangees} déjà là (inchangée(s))`,
  );
  dire('  Pour vous connecter (OTP_EN_CLAIR=1 affiche le code dans le terminal de l’API) :');
  dire(`    acheteuse : ${DEMO.acheteuse.email}`);
  for (const b of DEMO.boutiques) dire(`    boutique « ${b.nom} » : ${b.email}`);
}

try {
  await main();
} finally {
  await fermerDb();
}
