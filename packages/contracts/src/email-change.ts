/**
 * Contrat — le changement d'adresse email (F0.15)
 *
 * Spec : `docs/specs/F0.15-changement-email.md` §4. Tout est sous `/moi` (le
 * compte connecté), sauf la contestation, qui arrive par un lien de courriel
 * et n'a donc pas de session.
 */
import { z } from 'zod';

import { otpCode } from './auth.js';
import { emailSchema } from './common.js';

/** RE-4 — une demande vit trente minutes, du premier code à la bascule. */
export const EMAIL_CHANGE_TTL_MS = 30 * 60 * 1000;

/** RE-5, RE-6 — sept jours pour contester, et le numéro mobile money gelé autant. */
export const EMAIL_CHANGE_CONTEST_MS = 7 * 24 * 60 * 60 * 1000;

/** Les pas encore ouverts. `completed`, `contested`, `abandoned` ne se lisent pas ici. */
export const EmailChangeStepSchema = z.enum(['requested', 'old_verified']);
export type EmailChangeStep = z.infer<typeof EmailChangeStepSchema>;

/** Une demande ouverte. `newEmail` : `null` tant que le pas « nouvelle adresse » n'a pas eu lieu. */
export const EmailChangeRequestSchema = z.object({
  step: EmailChangeStepSchema,
  newEmail: z.string().nullable(),
  /** En millisecondes epoch. */
  expiresAt: z.number(),
});
export type EmailChangeRequest = z.infer<typeof EmailChangeRequestSchema>;

/**
 * `GET /moi/email/changement` — de quoi reprendre au bon pas (RE-4) : l'adresse
 * ACTUELLE du compte (celle du serveur, pas celle rangée sur l'appareil, qui a
 * pu changer ailleurs), et la demande ouverte, ou `null`.
 */
export const EmailChangeStateSchema = z.object({
  email: z.string(),
  request: EmailChangeRequestSchema.nullable(),
});
export type EmailChangeState = z.infer<typeof EmailChangeStateSchema>;

/** Les réponses d'un envoi de code : l'état, et la durée du code envoyé. */
export const EmailChangeSentSchema = z.object({
  step: EmailChangeStepSchema,
  newEmail: z.string().nullable(),
  expiresAt: z.number(),
  expiresInS: z.number().int().positive(),
});
export type EmailChangeSent = z.infer<typeof EmailChangeSentSchema>;

export const EmailChangeCodeSchema = z.object({ code: otpCode }).strict();
export type EmailChangeCode = z.infer<typeof EmailChangeCodeSchema>;

export const EmailChangeNewSchema = z.object({ newEmail: emailSchema }).strict();
export type EmailChangeNew = z.infer<typeof EmailChangeNewSchema>;

/** La bascule, ou la contestation : l'adresse du compte désormais. */
export const EmailChangeDoneSchema = z.object({ email: z.string() });
export type EmailChangeDone = z.infer<typeof EmailChangeDoneSchema>;

/** D4 — 32 octets en base64url : 43 caractères. */
export const contestToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/, {
  message: 'Le lien de contestation est mal formé.',
});

export const EmailContestSchema = z.object({ token: contestToken }).strict();
export type EmailContest = z.infer<typeof EmailContestSchema>;

export const PATHS = {
  changement: '/moi/email/changement',
  ancienne: '/moi/email/changement/ancienne',
  nouvelle: '/moi/email/changement/nouvelle',
  confirmer: '/moi/email/changement/confirmer',
  contester: '/identite/email/contester',
} as const;
