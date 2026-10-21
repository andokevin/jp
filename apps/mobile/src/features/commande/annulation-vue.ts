/** F3.8 — l'annulation côté écran, logique pure. Le serveur décide ; l'écran annonce. */
import { order } from '@jp/contracts';
import { ariary, formatBare } from '@jp/money';
import { ApiRequestFailed, Offline } from '@jp/identite';

import type { LibellesCommande } from './libelles.js';

const ar = (n: number) => formatBare(ariary(n));

/** Le lien « Annuler la commande » est-il proposé ? */
export const annulable = (c: Pick<order.Order, 'status'>): boolean =>
  order.peutAnnulerAcheteuse(c.status);

/** RB7 — ce qui se passera, dit AVANT d'appuyer. */
export function consequence(c: Pick<order.Order, 'status' | 'totalAriary'>, l: LibellesCommande) {
  return c.status === 'awaiting_payment'
    ? l.annulerAvantPaiement
    : l.annulerApresPaiement.replace('{montant}', ar(c.totalAriary));
}

/** La phrase d'une commande annulée ou remboursée ; `null` sinon. */
export function phraseAnnulee(
  c: Pick<order.Order, 'status' | 'totalAriary' | 'cancellation'>,
  l: LibellesCommande,
): string | null {
  if (!c.cancellation) return null;
  const qui = c.cancellation.by === 'buyer' ? l.annuleeParVous : l.annuleeParBoutique;
  return c.status === 'refunded'
    ? `${qui} ${l.rembourseeTexte.replace('{montant}', ar(c.totalAriary))}`
    : qui;
}

export function erreurAnnulation(e: unknown, l: LibellesCommande): string {
  if (e instanceof Offline) return l.horsLigne;
  const code = e instanceof ApiRequestFailed ? e.body?.code : undefined;
  return code === 'COMMANDE_EXPEDIEE' ? l.dejaExpediee : l.erreur;
}
