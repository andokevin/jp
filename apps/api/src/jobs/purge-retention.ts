/**
 * La file `purge-retention` — F13.7 (RC-4)
 *
 * Chaque nuit, ce qui a dépassé la durée de conservation annoncée dans la
 * politique de confidentialité est effacé. Aucune logique ici : le module
 * `exploitation` purge, l'adaptateur relaie. Rejouée, la purge n'efface rien
 * de plus.
 */
import type { Job } from 'bullmq';
import type { PrismaClient } from '../genere/prisma/client.js';
import { service as exploitation } from '../modules/exploitation/index.js';

export const TACHE_PURGE = 'purge-retention' as const;

/** 3 h 41 à Madagascar (0 h 41 UTC) : après le recalcul des délais, hors de l'heure ronde. */
export const MOTIF_PURGE = '41 0 * * *';

export function traiterPurgeRetention(db: PrismaClient, maintenant: () => Date = () => new Date()) {
  return async (job: Job): Promise<void> => {
    if (job.name !== TACHE_PURGE) return;
    await exploitation.retention.purger(db, maintenant());
  };
}
