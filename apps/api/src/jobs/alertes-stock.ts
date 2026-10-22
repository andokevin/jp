/**
 * La file `alertes-stock` — F1.6 (RS-7, D3)
 *
 * Un balayage toutes les cinq minutes. Aucune logique ici : le module `stock`
 * décide, l'adaptateur relaie. Un balayage rejoué ne double rien : la marque
 * de franchissement est posée avec la notification.
 */
import type { Job } from 'bullmq';
import type { PrismaClient } from '../genere/prisma/client.js';
import { alertes } from '../modules/stock/index.js';

export const TACHE_ALERTES = 'balayage-alertes' as const;

/** Toutes les cinq minutes : une rupture est connue avant le prochain direct. */
export const MOTIF_ALERTES = '*/5 * * * *';

export function traiterAlertesStock(db: PrismaClient, maintenant: () => Date = () => new Date()) {
  return async (job: Job): Promise<void> => {
    if (job.name !== TACHE_ALERTES) return;
    await alertes.balayer(db, maintenant());
  };
}
