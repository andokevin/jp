/** V2-3 — les abonnements côté écran, logique pure (testée sans React Native). */
import type { follow } from '@jp/contracts';

import type { LibellesAbonnements } from './libelles.js';

/**
 * R-Q1 — l'état affiché tout de suite après l'appui (mise à jour optimiste) ;
 * la réponse du serveur le remplace, un échec le rend.
 */
export function basculer(e: follow.FollowState): follow.FollowState {
  return {
    following: !e.following,
    promoNotifications: e.promoNotifications,
    followersCount: Math.max(0, e.followersCount + (e.following ? -1 : 1)),
  };
}

/** « 3 nouveautés cette semaine », ou le calme. */
export function activite(l: LibellesAbonnements, f: follow.FollowedShop): string {
  return f.newArticles > 0 ? l.nouveautes(f.newArticles) : l.calme;
}

/** « Depuis le 12 juin » — à l'heure de Madagascar (UTC+3). */
export function depuis(l: LibellesAbonnements, iso: string): string {
  const d = new Date(new Date(iso).getTime() + 3 * 3_600_000);
  return l.depuis.replace('{date}', `${d.getUTCDate()} ${l.mois[d.getUTCMonth()] ?? ''}`.trim());
}

/** Change le réglage de promotions d'une boutique dans une page déjà lue. */
export function reglerDans(
  elements: readonly follow.FollowedShop[],
  boutiqueId: string,
  promoNotifications: boolean,
): readonly follow.FollowedShop[] {
  return elements.map((f) => (f.boutique.id === boutiqueId ? { ...f, promoNotifications } : f));
}

/** Retire une boutique d'une page déjà lue (« Ne plus suivre »). */
export function retirerDe(
  elements: readonly follow.FollowedShop[],
  boutiqueId: string,
): readonly follow.FollowedShop[] {
  return elements.filter((f) => f.boutique.id !== boutiqueId);
}
