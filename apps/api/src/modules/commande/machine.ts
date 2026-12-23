/**
 * Commande — LA machine à états (F3.7, RC-7 ; CDC §4.1)
 *
 * Une seule, partagée par toutes les origines (F3.14). **Toute transition
 * non listée est refusée** : la table ci-dessous est la règle, pas une
 * documentation de la règle. Aucun autre fichier n'écrit `sales_order.status`.
 */
import type { order as contrat } from '@jp/contracts';
import type { Prisma } from '../../genere/prisma/client.js';
import { service as fidelite } from '../fidelite/index.js';
import { ERREURS } from './erreurs.js';

type Statut = contrat.OrderStatus;

export const TRANSITIONS: Readonly<Record<Statut, readonly Statut[]>> = {
  draft: ['awaiting_payment', 'cancelled'],
  // F3.8 — l'acheteuse renonce avant de payer ; F4.1 — le paiement arrive.
  awaiting_payment: ['paid', 'cancelled'],
  // Précommande (seuil) ; F3.9 — la boutique refuse : remboursée.
  paid: ['preparing', 'awaiting_threshold', 'refunded'],
  awaiting_threshold: ['preparing', 'refunded'],
  preparing: ['shipped', 'refunded'],
  shipped: ['delivered'],
  delivered: ['confirmed'],
  confirmed: [],
  cancelled: [],
  refunded: [],
};

export function peutPasser(de: Statut, vers: Statut): boolean {
  return TRANSITIONS[de].includes(vers);
}

/** @throws TRANSITION_INTERDITE */
export function exigerTransition(de: Statut, vers: Statut): void {
  if (!peutPasser(de, vers)) throw ERREURS.TRANSITION_INTERDITE(de, vers);
}

/**
 * Le seul écrivain du statut. L'écriture est conditionnée par le statut lu
 * (`WHERE status = de`) : si une autre transaction l'a changé entre-temps,
 * rien n'est écrit et `COMMANDE_MODIFIEE` est levée.
 */
export async function changerStatut(
  tx: Prisma.TransactionClient,
  orderId: string,
  de: Statut,
  vers: Statut,
): Promise<void> {
  exigerTransition(de, vers);
  const { count } = await tx.salesOrder.updateMany({
    where: { id: orderId, status: de },
    data: { status: vers },
  });
  if (count === 0) throw ERREURS.COMMANDE_MODIFIEE();
  // V2-9 (F7.12) — le parrainage se valide sur les faits : la première vente
  // d'une boutique invitée (payée), la première commande d'une amie (confirmée).
  if (vers === 'paid') await fidelite.parrainage.surPayee(tx, orderId, new Date());
  if (vers === 'confirmed') {
    await fidelite.parrainage.surConfirmee(tx, orderId, new Date());
    // V2-11 (R-R2, R-R11) — le journal et le rang : seules les confirmées comptent.
    await fidelite.rang.surConfirmee(tx, orderId, new Date());
  }
}
