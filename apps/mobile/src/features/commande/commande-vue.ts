/** F3.7 — la commande côté écran, logique pure. Les montants viennent du serveur. */
import { article, type order } from '@jp/contracts';
import { ariary, formatBare } from '@jp/money';

import type { LibellesCommande } from './libelles.js';

export const montant = (n: number): string => `${formatBare(ariary(n))} Ar`;

/** « Offerte » à 0, sinon le montant. */
export const texteFrais = (n: number, l: LibellesCommande): string =>
  n === 0 ? l.offerte : montant(n);

/** « Robe wax · M × 2 » */
export function texteLigne(x: order.OrderLine): string {
  const v = article.libelleVariante(x.size, x.color);
  return `${x.name}${v === '—' ? '' : ` · ${v}`} × ${x.quantity}`;
}

/** Une ligne de liste : « Robe wax et 2 autres » ; une seule ligne : son nom. */
export function resume(o: order.Order): string {
  const [premiere, ...autres] = o.lines;
  if (!premiere) return '';
  return autres.length === 0 ? premiere.name : `${premiere.name} +${autres.length}`;
}

/**
 * F5.9 (RD-4) — « Livraison annoncée vers le 24 oct. » : la promesse figée à
 * l'achat, tant que le colis n'est pas arrivé ; `null` ensuite ou sans annonce.
 */
export function texteAnnonce(
  c: Pick<order.Order, 'announcedDeliveryBy' | 'status'>,
  l: LibellesCommande,
): string | null {
  if (!c.announcedDeliveryBy) return null;
  if (
    !['awaiting_payment', 'paid', 'awaiting_threshold', 'preparing', 'shipped'].includes(c.status)
  ) {
    return null;
  }
  const [, m, j] = c.announcedDeliveryBy.split('-');
  return l.livraisonAnnoncee.replace('{date}', `${Number(j)} ${l.moisCourts[Number(m) - 1] ?? ''}`);
}
