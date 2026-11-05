/** V2-9 — le parrainage côté écran, logique pure (sans React Native). */
import { referral } from '@jp/contracts';
import { ariary, formatBare } from '@jp/money';

import type { LibellesParrainage } from './libelles.js';

/** « JPAB23CD » → « JP AB2 3CD » : trois morceaux, plus faciles à dicter. */
export function codeLisible(code: string): string {
  return `${code.slice(0, 2)} ${code.slice(2, 5)} ${code.slice(5)}`;
}

/** Le code tapé, prêt à envoyer — ou `null` s'il n'a pas la forme d'un code. */
export function codeSaisi(brut: string): string | null {
  const c = referral.normaliserCode(brut);
  return referral.CODE_PARRAINAGE.test(c) ? c : null;
}

/** « 3 févr. 2027 » — à l'heure de Madagascar. */
export function dateLongue(l: LibellesParrainage, iso: string): string {
  const d = new Date(new Date(iso).getTime() + 3 * 3_600_000);
  return `${d.getUTCDate()} ${l.mois[d.getUTCMonth()] ?? ''} ${d.getUTCFullYear()}`;
}

export const montantAr = (n: number): string => formatBare(ariary(n));

/** Les bons à montrer : les vivants d'abord (disponible, réservé), puis les autres. */
export function bonsTries(bons: readonly referral.Voucher[]): readonly referral.Voucher[] {
  const rang: Record<referral.VoucherStatus, number> = {
    disponible: 0,
    reserve: 1,
    utilise: 2,
    expire: 3,
  };
  return [...bons].sort((a, b) => rang[a.status] - rang[b.status]);
}

/** Le message de partage pour un type d'invitation. */
export function messageInvitation(
  l: LibellesParrainage,
  type: referral.ReferralType,
  r: referral.ReferralSummary,
): string | null {
  if (type === 'acheteuse') return l.messageAmie(r.codes.acheteuse, r.rules.discountPercent);
  return r.codes.boutique ? l.messageBoutique(r.codes.boutique) : null;
}

/** « J'ai un code » reste visible tant qu'un des deux parrainages est encore à prendre. */
export function peutSaisirCode(r: referral.ReferralSummary): boolean {
  const types = new Set(r.invitee.map((i) => i.type));
  return !types.has('acheteuse') || (r.codes.boutique !== null && !types.has('boutique'));
}
