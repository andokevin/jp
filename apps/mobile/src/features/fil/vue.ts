/** V2-5 — le fil côté écran, logique pure. */
import type { feed } from '@jp/contracts';

import type { LibellesFil } from './libelles.js';

/** Le jour malgache de `maintenant` (UTC+3), au format du serveur. */
function jourDe(d: Date): string {
  return new Date(d.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
}

/** « aujourd'hui », « hier », « 5 nov. » — pour un jour `2026-11-05`. */
export function texteJour(l: LibellesFil, jour: string, maintenant: Date): string {
  if (jour === jourDe(maintenant)) return l.aujourdhui;
  if (jour === jourDe(new Date(maintenant.getTime() - 24 * 3_600_000))) return l.hier;
  const [, m, j] = jour.split('-').map(Number);
  return `${j} ${l.mois[(m ?? 1) - 1] ?? ''}`.trim();
}

/** Le titre d'une carte. */
export function titreCarte(l: LibellesFil, e: feed.FeedItem): string {
  switch (e.type) {
    case 'nouveautes':
      return l.nouveautes(e.count, e.boutique.nom);
    case 'promo':
      return l.promoChez.replace('{boutique}', e.boutique.nom);
    case 'direct':
      return e.direct.title;
  }
}

/** Une clé stable par carte. */
export function cleCarte(e: feed.FeedItem): string {
  switch (e.type) {
    case 'nouveautes':
      return `n:${e.boutique.id}:${e.jour}`;
    case 'promo':
      return `p:${e.article.id}`;
    case 'direct':
      return `d:${e.direct.id}`;
  }
}
