/**
 * F0.10 — l'invité sur l'appareil : le mode, le jeton, l'intention
 *
 * Spec : `docs/specs/F0.10-invite.md` RI-2, RI-6, RI-7. Les DÉCISIONS sont
 * dans `@jp/identite` (`usableGuestToken`, `resumeTarget`…) ; ce fichier ne
 * fait que ranger et relire, dans le bon magasin :
 *
 *   · le mode invité et l'intention → magasin ordinaire (pas des secrets) ;
 *   · le jeton → trousseau : il permet de réserver et de rattacher.
 */
import {
  makeGuestIntent,
  parseGuestIntent,
  parseStoredGuest,
  resumeTarget,
  usableGuestToken,
  type GuestClient,
  type GuestIntent,
  type ResumeTarget,
  type StoredGuest,
} from '@jp/identite';

import { CLES, type Magasin } from './magasin.js';

export async function jetonInviteRange(trousseau: Magasin): Promise<StoredGuest | null> {
  return parseStoredGuest(await trousseau.lire(CLES.inviteJeton));
}

/**
 * Le jeton pour un « Je prends » (F1.10 l'appellera) : celui rangé s'il lui
 * reste une réservation entière, sinon un neuf — créé seulement MAINTENANT,
 * jamais à l'ouverture de l'application (RI-2).
 */
export function jetonPourReserver(
  trousseau: Magasin,
  client: Pick<GuestClient, 'create'>,
  maintenant: number,
): Promise<string> {
  /*
   * Une création À LA FOIS par trousseau. Deux « Je prends » rapprochés
   * créeraient sinon deux sessions ; la seconde écraserait la première au
   * trousseau, et la réservation posée avec la première ne serait jamais
   * rattachée (défaut trouvé en revue). Le second appel attend le premier.
   */
  const enCours = creations.get(trousseau);
  if (enCours) return enCours;
  const promesse = (async () => {
    const range = usableGuestToken(await jetonInviteRange(trousseau), maintenant);
    if (range !== null) return range;
    const neuf = await client.create();
    await trousseau.ecrire(CLES.inviteJeton, JSON.stringify(neuf));
    return neuf.token;
  })().finally(() => creations.delete(trousseau));
  creations.set(trousseau, promesse);
  return promesse;
}

/** Les créations en vol, par trousseau — une `WeakMap` : rien ne retient un magasin jeté. */
const creations = new WeakMap<Magasin, Promise<string>>();

export async function oublierJetonInvite(trousseau: Magasin): Promise<void> {
  await trousseau.effacer(CLES.inviteJeton);
}

/** RI-7 — mémorise où revenir. `false` si l'intention ne décrit pas un retour possible. */
export async function memoriserIntention(
  magasin: Magasin,
  entree: Omit<GuestIntent, 'createdAt'>,
  maintenant: number,
): Promise<boolean> {
  const intention = makeGuestIntent(entree, maintenant);
  if (intention === null) return false;
  await magasin.ecrire(CLES.inviteIntention, JSON.stringify(intention));
  return true;
}

/**
 * RI-7 — lit l'intention ET l'efface, puis dit où aller — seulement si le
 * compte a repris au moins une réservation. Effacée même trop vieille : une intention ne sert qu'une fois, et une reprise rejouée au
 * lancement suivant ramènerait sur un article qu'on a quitté.
 */
export async function reprendreIntention(
  magasin: Magasin,
  maintenant: number,
  reservationsRattachees: number | undefined,
): Promise<ResumeTarget | null> {
  const intention = parseGuestIntent(await magasin.lire(CLES.inviteIntention));
  await magasin.effacer(CLES.inviteIntention);
  return resumeTarget(intention, maintenant, reservationsRattachees);
}
