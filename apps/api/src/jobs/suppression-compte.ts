/**
 * La file `suppression-compte` — F0.11
 *
 * Un balayage par nuit. Aucune logique ici : le module `identite` décide,
 * l'adaptateur relaie. Pourquoi un balayage et pas un travail retardé de 30
 * jours par demande : une demande annulée laisserait un travail orphelin dans
 * Redis, et Redis n'est jamais l'autorité — la date est en base, le balayage
 * la lit.
 */
import type { Job } from 'bullmq';
import type { PrismaClient } from '../genere/prisma/client.js';
import { compte } from '../modules/identite/index.js';

export const TACHE_BALAYAGE = 'balayage' as const;

/** Chaque nuit à 2 h, heure de Madagascar (23 h UTC) : le creux du trafic. */
export const MOTIF_BALAYAGE = '0 23 * * *';

export function traiterSuppressionCompte(
  db: PrismaClient,
  maintenant: () => Date = () => new Date(),
) {
  return async (job: Job): Promise<void> => {
    if (job.name !== TACHE_BALAYAGE) return;
    await compte.anonymiserEchus(db, maintenant());
  };
}
