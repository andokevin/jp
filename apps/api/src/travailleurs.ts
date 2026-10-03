/**
 * Le processus des travailleurs — ce qui consomme les files
 *
 * **Un processus à part de l'API**, pour deux raisons. Un travailleur qui lit
 * chez un prestataire lent ne doit pas prendre de place dans la boucle qui
 * répond aux applications ; et l'API doit pouvoir redémarrer sans perdre un
 * travail en cours — BullMQ le redistribue à un travailleur vivant.
 *
 * Comme `main.ts`, il assemble et ne calcule jamais.
 *
 * Usage : `pnpm --filter @jp/api travailleurs`
 */
import { db, fermerDb } from './plateforme/db.js';
import { configVerification } from './plateforme/config.js';
import { dependancesVerification } from './modules/identite/index.js';
import type { Worker } from 'bullmq';
import { fermerFiles, file, travailleur } from './jobs/index.js';
import { PERIODE_RECONCILIATION_MS, TACHES, traiterVerification } from './jobs/verification.js';

const base = db();
const cfg = configVerification(process.env);

const travailleurs: Worker[] = [];

if (cfg) {
  const deps = dependancesVerification(cfg);
  // Deux à la fois : chaque travail appelle Didit, et un débit de sortie
  // modeste vaut mieux qu'une salve de 429.
  travailleurs.push(
    travailleur('verification', traiterVerification(base, deps), { concurrence: 2 }),
  );
  // Répétition posée par clé fixe : redémarrer le processus ne l'empile pas deux fois.
  await file('verification').upsertJobScheduler(
    TACHES.reconciliation,
    { every: PERIODE_RECONCILIATION_MS },
    { name: TACHES.reconciliation, data: {} },
  );
} else {
  console.warn('[travailleurs] vérification non configurée — file `verification` non consommée.');
}

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    void (async () => {
      await Promise.all(travailleurs.map((t) => t.close()));
      await fermerFiles();
      await fermerDb();
      process.exit(0);
    })();
  });
}
