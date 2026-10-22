/**
 * La file `expiration-reservation` — F1.10 (D4)
 *
 * « Le travail le plus critique du projet » (FILES) : s'il prend du retard,
 * le stock se bloque. Toutes les 5 secondes ; le module `stock` décide,
 * l'adaptateur relaie. L'expiration paresseuse (RR-7) couvre l'intervalle.
 */
import type { Job } from 'bullmq';
import type { PrismaClient } from '../genere/prisma/client.js';
import { reservations } from '../modules/stock/index.js';

export const TACHE_EXPIRATION = 'expiration' as const;
export const PERIODE_EXPIRATION_MS = 5_000;

export function traiterExpirationReservation(db: PrismaClient) {
  return async (job: Job): Promise<void> => {
    if (job.name !== TACHE_EXPIRATION) return;
    await reservations.expirerEchues(db);
  };
}
