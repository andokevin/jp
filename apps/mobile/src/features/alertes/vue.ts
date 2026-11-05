/** V2-7 — les alertes côté écran, logique pure. */
import type { restock } from '@jp/contracts';

import type { LibellesAlertes } from './libelles.js';

/** La phrase d'état de l'alerte dans la feuille, ou `null` (pas encore demandée). */
export function texteEtat(l: LibellesAlertes, e: restock.RestockAlertState): string | null {
  if (!e.active) return null;
  if (e.notified) return l.revenue;
  return e.position ? l.rang(e.position) : null;
}

/** Le statut d'une ligne de « Mes alertes ». */
export function statutAlerte(
  l: LibellesAlertes,
  a: restock.RestockAlert,
): { readonly texte: string; readonly vif: boolean } {
  if (a.notifiedAt === null) return { texte: l.enAttente, vif: false };
  return a.available > 0 ? { texte: l.disponible, vif: true } : { texte: l.repartie, vif: false };
}
