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
import { service as catalogue } from '../modules/catalogue/index.js';

export const TACHE_ALERTES = 'balayage-alertes' as const;
/** V2-7 (F7.4) — les retours en stock, servis dans l'ordre des demandes. */
export const TACHE_RETOURS = 'retours-stock' as const;
/** Chaque minute : une pièce revenue est proposée vite, avant d'être reprise. */
export const PERIODE_RETOURS_MS = 60_000;

/** Toutes les cinq minutes : une rupture est connue avant le prochain direct. */
export const MOTIF_ALERTES = '*/5 * * * *';

export function traiterAlertesStock(db: PrismaClient, maintenant: () => Date = () => new Date()) {
  return async (job: Job): Promise<void> => {
    if (job.name === TACHE_RETOURS) {
      await catalogue.retours.prevenir(db, maintenant());
      return;
    }
    if (job.name !== TACHE_ALERTES) return;
    await alertes.balayer(db, maintenant());
  };
}
