/**
 * La file `rang-client` — V2-11 (F7.18, R-R10, R-R11)
 *
 * Chaque nuit : le journal des commandes confirmées rattrapé (rien d'ajouté
 * s'il est à jour), les paliers échus recalculés (la fenêtre de 12 mois a
 * glissé), et les clientes prévenues 30 jours avant de perdre un palier. Le
 * recalcul à chaque confirmation, lui, se fait dans la transaction de la
 * commande. Rejouée, la tâche ne refait rien.
 */
import type { Job } from 'bullmq';
import type { PrismaClient } from '../genere/prisma/client.js';
import { service as fidelite } from '../modules/fidelite/index.js';

export const TACHE_RANGS = 'rangs-nuit' as const;

/** 4 h 23 à Madagascar (1 h 23 UTC) : après la purge, hors de l'heure ronde. */
export const MOTIF_RANGS = '23 1 * * *';

export function traiterRangsClients(db: PrismaClient, maintenant: () => Date = () => new Date()) {
  return async (job: Job): Promise<void> => {
    if (job.name !== TACHE_RANGS) return;
    await fidelite.rang.balayer(db, maintenant());
  };
}
