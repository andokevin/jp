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

/**
 * La phrase d'une commande annulée ou remboursée ; `null` sinon. Du point de
 * vue de qui la lit : l'acheteuse (« Vous avez annulé… JP vous rembourse »)
 * ou la boutique (« L'acheteuse a annulé… JP rembourse l'acheteuse »).
 */
export function phraseAnnulee(
  c: Pick<order.Order, 'status' | 'totalAriary' | 'cancellation'>,
  l: LibellesCommande,
  pointDeVue: 'acheteuse' | 'boutique' = 'acheteuse',
): string | null {
  if (!c.cancellation) return null;
  const parSoi = (c.cancellation.by === 'buyer') === (pointDeVue === 'acheteuse');
  const qui = parSoi
    ? l.annuleeParVous
    : pointDeVue === 'acheteuse'
      ? l.annuleeParBoutique
      : l.annuleeParAcheteuse;
  if (c.status !== 'refunded') return qui;
  const rembourse = pointDeVue === 'acheteuse' ? l.rembourseeTexte : l.rembourseeBoutique;
  return `${qui} ${rembourse.replace('{montant}', ar(c.totalAriary))}`;
}

export function erreurAnnulation(e: unknown, l: LibellesCommande): string {
  if (e instanceof Offline) return l.horsLigne;
  const code = e instanceof ApiRequestFailed ? e.body?.code : undefined;
  return code === 'COMMANDE_EXPEDIEE' ? l.dejaExpediee : l.erreur;
}

// ── F3.9 — la boutique ────────────────────────────────────────────────────────

/** Le lien « Annuler et rembourser » : seulement une commande payée, pas encore partie. */
export const annulableBoutique = (c: Pick<order.Order, 'status'>): boolean =>
  order.peutAnnulerBoutique(c.status);

/** RB-3 — le motif est obligatoire, et « Autre » exige un texte. */
export function saisieBoutique(
  motif: order.ShopCancelReason | null,
  note: string,
): order.ShopOrderCancel | null {
  if (!motif) return null;
  const n = note.trim();
  if (motif === 'autre') return n ? { reason: motif, note: n.slice(0, 200) } : null;
  return { reason: motif };
}

/** « Vous avez annulé 2 commande(s) sur 10… » — `null` sans annulation. */
export function compteAnnulations(
  liste: Pick<order.ShopOrderList, 'cancelledByShop30d' | 'orders30d'>,
  l: LibellesCommande,
): string | null {
  if (liste.cancelledByShop30d === 0) return null;
  return `${l.compteAnnulations
    .replace('{n}', String(liste.cancelledByShop30d))
    .replace('{m}', String(liste.orders30d))} ${l.avertissementScore}`;
}

export const consequenceBoutique = (c: Pick<order.Order, 'totalAriary'>, l: LibellesCommande) =>
  l.consequenceBoutique.replace('{montant}', ar(c.totalAriary));
