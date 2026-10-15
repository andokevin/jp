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
