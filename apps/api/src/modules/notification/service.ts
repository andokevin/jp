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
   * l'appelant : l'avertissement et l'opération qu'il annonce sont validés
   * ensemble, ou pas du tout. Ni plafond ni préférence : un avertissement de
   * sécurité ne se désactive pas (R-U4 ne vise que les notifications d'usage).
   *
   * Aucun envoyeur n'existe encore : la ligne attend en `pending`, avec
   * l'adresse dans `data.adresse` — c'est là que l'envoyeur la lira.
   */
  async courrielSecurite(tx: Prisma.TransactionClient, c: CourrielSecurite): Promise<void> {
    await tx.notification.create({
      data: {
        recipientId: c.destinataireId,
        type: c.type,
        channel: 'email',
        title: c.titre,
        body: c.corps,
        data: { ...(c.donnees ?? {}), adresse: c.adresse } as Prisma.InputJsonValue,
      },
    });
  },
} as const;
