/**
 * La file `notification` — F13.3 (lot MVP 3) : la poussée sur le téléphone
 *
 * Toutes les 30 secondes, les notifications in-app pas encore poussées
 * partent vers les appareils de leurs destinataires. Aucune logique ici : le
 * module `notification` réserve et envoie. Rejoué, le passage ne repousse
 * rien (chaque notification est réservée avant l'envoi).
 */
import type { Job } from 'bullmq';
import type { PrismaClient } from '../genere/prisma/client.js';
import { pousser, type FournisseurPush } from '../modules/notification/index.js';

export const TACHE_PUSH = 'envoi-push' as const;

/** Trente secondes : « votre commande est expédiée » n'a pas à attendre plus. */
export const PERIODE_PUSH_MS = 30_000;

export function traiterEnvoiPush(
  db: PrismaClient,
  fournisseur: FournisseurPush,
  maintenant: () => Date = () => new Date(),
) {
  return async (job: Job): Promise<void> => {
    if (job.name !== TACHE_PUSH) return;
    const bilan = await pousser(db, fournisseur, maintenant());
    if (bilan.paquetsEchoues > 0) {
      console.warn(`[envoi-push] Expo a refusé ${bilan.paquetsEchoues} paquet(s).`);
    }
  };
}
