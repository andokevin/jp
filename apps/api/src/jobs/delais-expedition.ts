/**
 * La file `delais-expedition` — F5.9 (RD-1, D1)
 *
 * Chaque nuit, le délai d'expédition mesuré de chaque boutique. Aucune
 * logique ici : le module `commande` calcule, l'adaptateur relaie. Rejoué, le
 * calcul écrit la même chose.
 */
import type { Job } from 'bullmq';
import type { PrismaClient } from '../genere/prisma/client.js';
import { service as commande } from '../modules/commande/index.js';

export const TACHE_DELAIS = 'recalcul-delais' as const;

/** 3 h 17 à Madagascar (0 h 17 UTC) : loin des ventes du soir, hors de l'heure ronde. */
export const MOTIF_DELAIS = '17 0 * * *';

export function traiterDelaisExpedition(
  db: PrismaClient,
  maintenant: () => Date = () => new Date(),
) {
  return async (job: Job): Promise<void> => {
    if (job.name !== TACHE_DELAIS) return;
    await commande.delais.recalculer(db, maintenant());
  };
}
