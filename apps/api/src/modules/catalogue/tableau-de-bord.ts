/**
 * Catalogue — le tableau de bord de la propriétaire (F1.19, RC-4, D2, D3)
 *
 * Le chiffre des 30 derniers jours par origine, calculé à la lecture.
 */
import type { dashboard as contrat } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';

/** RC-4 — les statuts qui comptent comme vendus : payés ou au-delà. */
export const STATUTS_VENDUS = [
  'paid',
  'awaiting_threshold',
  'preparing',
  'shipped',
  'delivered',
  'confirmed',
] as const;

export async function lire(
  db: PrismaClient,
  shopId: string,
  maintenant?: Date,
): Promise<contrat.TableauDeBord> {
  void [db, shopId, maintenant];
  throw new Error('F1.19 — à écrire (#91)');
}
