/**
 * Contrat — le téléphone en contact de livraison (F0.16)
 *
 * Spec : `docs/specs/F0.16-telephone.md` §4. Le téléphone n'est PAS un
 * identifiant (F0.1) : c'est le numéro par lequel la boutique joint
 * l'acheteuse pour la remise.
 */
import { z } from 'zod';

import { otpCode } from './auth.js';

/** RT-3 — au-delà, le client propose « Continuer sans vérifier » (R-C16). */
export const PHONE_SKIP_AFTER_S = 60;

/**
 * D1 — le format stocké : national, `0` + 9 chiffres, préfixe mobile 032 à
 * 039. Accepte les espaces, tirets, points, parenthèses, et les formes
 * internationales `+261…` / `261…` / `00261…`. `null` si ce n'est pas un
 * numéro mobile malgache.
 */
export function normaliserTelephone(saisie: string): string | null {
  let chiffres = saisie.replace(/[\s.\-()]/g, '');
  if (chiffres.startsWith('+')) chiffres = chiffres.slice(1);
  if (chiffres.startsWith('00')) chiffres = chiffres.slice(2);
  if (chiffres.startsWith('261')) chiffres = `0${chiffres.slice(3)}`;
  if (!chiffres.startsWith('0')) chiffres = `0${chiffres}`;
  return /^03[2-9]\d{7}$/.test(chiffres) ? chiffres : null;
}

/** Le format international, pour le fournisseur SMS : `0341234567` → `+261341234567`. */
export function versE164(national: string): string {
  return `+261${national.slice(1)}`;
}

/** Une saisie de numéro, normalisée au passage : le serveur ne reçoit jamais deux écritures. */
export const phoneInput = z
  .string()
  .max(32)
  .transform((s, ctx) => {
    const n = normaliserTelephone(s);
    if (n === null) {
      ctx.addIssue({
        code: 'custom',
        message: 'Attendu un numéro mobile malgache (03X XX XXX XX).',
      });
      return z.NEVER;
    }
    return n;
  });

export const PhoneInputSchema = z.object({ phone: phoneInput }).strict();
export type PhoneInput = z.infer<typeof PhoneInputSchema>;

export const PhoneCodeSchema = z.object({ code: otpCode }).strict();
export type PhoneCode = z.infer<typeof PhoneCodeSchema>;

/** `GET /moi/telephone`. `phone` : `null` tant qu'aucun numéro n'est donné (RT-1). */
export const PhoneStateSchema = z.object({
  phone: z.string().nullable(),
  verified: z.boolean(),
});
export type PhoneState = z.infer<typeof PhoneStateSchema>;

/**
 * `POST /moi/telephone` → 202. `expiresInS` : `null` quand aucun code n'est
 * parti — numéro déjà vérifié (RT-6).
 */
export const PhoneSentSchema = PhoneStateSchema.extend({
  expiresInS: z.number().int().positive().nullable(),
  skipAfterS: z.number().int().positive(),
});
export type PhoneSent = z.infer<typeof PhoneSentSchema>;

export const PATHS = {
  telephone: '/moi/telephone',
  verifier: '/moi/telephone/verifier',
} as const;
