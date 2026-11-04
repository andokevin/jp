/**
 * La tâche `fin-promotions` de la file `promotion-programmee` — V2-2 (F1.9, R-U11)
 *
 * Chaque minute, les promotions finies rendent leur prix d'avant. Le module
 * `catalogue` décide, l'adaptateur relaie. Entre la fin et le passage, la
 * lecture ne montre plus de prix barré (`promoDe`) : rien de faux à l'écran.
 */
import type { Job } from 'bullmq';
import type { PrismaClient } from '../genere/prisma/client.js';
import { service as catalogue } from '../modules/catalogue/index.js';

export const TACHE_FIN_PROMOTIONS = 'fin-promotions' as const;
export const PERIODE_FIN_PROMOTIONS_MS = 60_000;

export function traiterFinPromotions(db: PrismaClient) {
  return async (job: Job): Promise<void> => {
    if (job.name !== TACHE_FIN_PROMOTIONS) return;
    await catalogue.promo.terminerEchues(db);
  };
}
