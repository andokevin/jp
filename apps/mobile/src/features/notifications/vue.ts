/** Lot MVP 3 — la boîte de notifications côté écran, logique pure. */
import type { notification } from '@jp/contracts';

import type { LibellesNotifications } from './libelles.js';

/** L'écran qu'ouvre une notification (expo-router), ou `null`. */
export function ecranDe(
  t: notification.NotificationItem['target'],
): { readonly pathname: string; readonly params: { readonly id: string } } | null {
  if (!t) return null;
  switch (t.kind) {
    case 'commande':
      return { pathname: '/commande/[id]', params: { id: t.id } };
    case 'commandeRecue':
      return { pathname: '/boutique/commandes/[id]', params: { id: t.id } };
    case 'remise':
      return { pathname: '/commande/remise/[id]', params: { id: t.id } };
    case 'remiseBoutique':
      return { pathname: '/boutique/commandes/remise/[id]', params: { id: t.id } };
    case 'article':
      return { pathname: '/article/[id]', params: { id: t.id } };
    case 'direct':
      return { pathname: '/direct/[id]', params: { id: t.id } };
    case 'questionsBoutique':
      return { pathname: '/boutique/questions', params: { id: t.id } };
  }
}

/**
 * « à l'instant », « il y a 5 min », « il y a 3 h », « hier », puis « 13 août » —
 * à l'heure de Madagascar (UTC+3) pour la date.
 */
export function quand(iso: string, maintenant: Date, l: LibellesNotifications): string {
  const ecartMin = Math.floor((maintenant.getTime() - new Date(iso).getTime()) / 60_000);
  if (ecartMin < 1) return l.aLInstant;
  if (ecartMin < 60) return l.ilYaMin.replace('{n}', String(ecartMin));
  if (ecartMin < 24 * 60) return l.ilYaH.replace('{n}', String(Math.floor(ecartMin / 60)));
  if (ecartMin < 48 * 60) return l.hier;
  const d = new Date(new Date(iso).getTime() + 3 * 60 * 60 * 1000);
  return `${d.getUTCDate()} ${l.moisCourts[d.getUTCMonth()] ?? ''}`;
}

/** « Notifications (3) », ou sans compte quand tout est lu. */
export function libelleEntree(unread: number, l: LibellesNotifications): string {
  return unread > 0
    ? l.entreeCompte.replace('{n}', unread > 99 ? '99+' : String(unread))
    : l.entree;
}
