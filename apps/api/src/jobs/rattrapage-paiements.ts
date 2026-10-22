/**
 * La file `rattrapage-paiements` — F4.10 (RB10)
 *
 * Toutes les deux minutes, les paiements encore en suspens sont relus chez
 * Papi : une notification perdue, une acheteuse qui a fermé l'application ne
 * laissent ni argent pris sans commande payée, ni stock bloqué. Aucune logique
 * ici : le module `paiement` décide. Rejoué, le passage n'écrit rien de plus
 * (chaque application est conditionnée au statut de la tentative).
 */
import type { Job } from 'bullmq';
import type { PrismaClient } from '../genere/prisma/client.js';
import { service as paiement } from '../modules/paiement/index.js';
import type { DependancesPaiement } from '../modules/paiement/paiements.js';

export const TACHE_RATTRAPAGE = 'rattrapage' as const;

/** Toutes les deux minutes : un lien Papi vit une heure, un oubli se voit vite. */
export const PERIODE_RATTRAPAGE_MS = 2 * 60_000;

export function traiterRattrapagePaiements(
  db: PrismaClient,
  deps: DependancesPaiement,
  maintenant: () => Date = () => new Date(),
) {
  return async (job: Job): Promise<void> => {
    if (job.name !== TACHE_RATTRAPAGE) return;
    const bilan = await paiement.rattrapage.rattraper(db, deps, maintenant());
    if (bilan.interrompu) console.warn('[rattrapage-paiements] Papi muet : passage interrompu.');
  };
}
