/**
 * F0.3 — le formulaire de récupération, sans écran : ce qui est tapé, ce qui
 * part, ce qui s'affiche. Spec : `docs/specs/F0.3-recuperation.md` RR-1.
 */
import { recovery } from '@jp/contracts';

import { plausibleEmail } from './flow.js';

/** Ce que l'écran tient : du texte, tel que tapé. */
export interface RecoveryForm {
  readonly oldEmail: string;
  readonly newEmail: string;
  readonly firstName: string;
  readonly lastOrder: string;
  readonly amount: string;
  readonly phone: string;
}

export const EMPTY_RECOVERY_FORM: RecoveryForm = {
  oldEmail: '',
  newEmail: '',
  firstName: '',
  lastOrder: '',
  amount: '',
  phone: '',
};

/**
 * « 034 12 345 67 », « 0341234567 », « 261341234567 », « +261 34 12 345 67 »
 * → `+261341234567`. `null` si ce n'est pas un numéro malgache.
 */
export function toMsisdn(texte: string): string | null {
  const chiffres = texte.replace(/\D/g, '');
  const national =
    chiffres.length === 10 && chiffres.startsWith('0')
      ? chiffres.slice(1)
      : chiffres.length === 12 && chiffres.startsWith('261')
        ? chiffres.slice(3)
        : chiffres.length === 9
          ? chiffres
          : null;
  const msisdn = national === null ? null : `+261${national}`;
  return msisdn !== null && /^\+261[23]\d{8}$/.test(msisdn) ? msisdn : null;
}

/** « 50 000 », « 50000 Ar », « 50.000 » → 50000 ; `null` si rien d'utilisable. */
export function toAmount(texte: string): number | null {
  const chiffres = texte.replace(/\D/g, '');
  if (chiffres.length === 0 || chiffres.length > 9) return null;
  const n = Number(chiffres);
  return n > 0 ? n : null;
}

/**
 * Le corps à envoyer, ou `null` s'il manque l'essentiel (les deux adresses,
 * différentes, et le prénom). Les champs facultatifs mal remplis sont
 * OMIS plutôt que bloquants : un téléphone illisible est un point perdu, pas
 * une raison d'empêcher la demande.
 */
export function toRecoveryRequest(f: RecoveryForm): recovery.RecoveryRequest | null {
  const oldEmail = f.oldEmail.trim().toLowerCase();
  const newEmail = f.newEmail.trim().toLowerCase();
  const firstName = f.firstName.trim();
  if (!plausibleEmail(oldEmail) || !plausibleEmail(newEmail)) return null;
  if (oldEmail === newEmail || firstName.length === 0) return null;
  const phone = toMsisdn(f.phone);
  const amount = toAmount(f.amount);
  const lastOrder = f.lastOrder.trim();
  const corps = {
    oldEmail,
    newEmail,
    firstName,
    ...(lastOrder ? { lastOrder: lastOrder.slice(0, 120) } : {}),
    ...(amount !== null ? { amount } : {}),
    ...(phone !== null ? { phone } : {}),
  };
  return recovery.RecoveryRequestSchema.safeParse(corps).success ? corps : null;
}
