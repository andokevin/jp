/**
 * Notification — la logique métier
 *
 * Transactions et invariants. Le service est le seul point d’entrée du
 * module pour les autres modules.
 */
import type { Prisma } from '../../genere/prisma/client.js';

/** Un avertissement de sécurité par courriel — F0.15 (spec D5). */
export interface CourrielSecurite {
  /** Le compte concerné (la ligne `notification` lui appartient). */
  readonly destinataireId: string;
  /**
   * L'adresse où l'envoyer — PAS forcément celle du compte : l'avertissement
   * d'un changement d'adresse part à l'ANCIENNE.
   */
  readonly adresse: string;
  readonly type: string;
  readonly titre: string;
  readonly corps: string;
  readonly donnees?: Readonly<Record<string, unknown>>;
}

export const service = {
  /**
   * Écrit un courriel de sécurité EN ATTENTE, dans la transaction de
   * l'appelant. Ni plafond ni préférence : un avertissement de sécurité ne
   * se désactive pas (R-U4 ne s'applique qu'aux notifications d'usage).
   */
  async courrielSecurite(_tx: Prisma.TransactionClient, _c: CourrielSecurite): Promise<void> {
    throw new Error('F0.15 — à écrire à l’étape backend (#561)');
  },
} as const;
