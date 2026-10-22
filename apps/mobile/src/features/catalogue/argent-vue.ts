/** Lot MVP 6 — « Mon argent » côté écran, logique pure. Les montants viennent du serveur. */
import type { payment } from '@jp/contracts';
import { ariary, formatBare } from '@jp/money';

import type { LibellesArticle } from './libelles.js';

/** « 48 760 Ar », signé pour un mouvement : « + 48 760 Ar », « − 20 000 Ar ». */
export function montantArgent(n: number, signe = false): string {
  const v = `${formatBare(ariary(Math.abs(n)))} Ar`;
  if (!signe) return n < 0 ? `− ${v}` : v;
  return n < 0 ? `− ${v}` : `+ ${v}`;
}

/** « Vente · #1042 », « Versement reçu · MV-123 ». */
export function libelleMouvement(
  m: payment.ShopMoney['movements'][number],
  l: LibellesArticle,
): string {
  const quoi = l.mouvementsArgent[m.kind];
  const detail = m.orderNumber ? `#${m.orderNumber}` : m.reference;
  return detail ? `${quoi} · ${detail}` : quoi;
}
