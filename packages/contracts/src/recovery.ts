/**
 * Contrat — la récupération d'un compte dont on a perdu la boîte mail (F0.3)
 *
 * Spec : `docs/specs/F0.3-recuperation.md` §5. Toutes ces routes sont
 * PUBLIQUES : la personne n'a, par définition, plus de session.
 */
import { z } from 'zod';

import { otpCode } from './auth.js';
import { emailSchema, phoneSchema } from './common.js';

/** RR-4 — la décision est calculée tout de suite, lisible une heure après. */
export const RECOVERY_ANSWER_DELAY_MS = 60 * 60 * 1000;

/** RR-10 — une acceptation jamais confirmée expire 72 h après l'échéance. */
export const RECOVERY_ACCEPTANCE_TTL_MS = 72 * 60 * 60 * 1000;

/** RR-5 — trois refus sur un même compte, puis trente jours de fermeture. */
export const RECOVERY_MAX_REJECTIONS = 3;
export const RECOVERY_LOCK_MS = 30 * 24 * 60 * 60 * 1000;

/** D2 — `REC-` + 8 caractères base32 (sans 0, 1, 8, 9 : pas de confusion avec O, I, B, g). */
export const recoveryNumber = z.string().regex(/^REC-[A-Z2-7]{8}$/, {
  message: 'Le numéro de dossier est mal formé.',
});

/** RR-1 — `POST /identite/recuperation`. Montant en ariary, entier. */
export const RecoveryRequestSchema = z
  .object({
    oldEmail: emailSchema,
    newEmail: emailSchema,
    firstName: z.string().trim().min(1).max(60),
    lastOrder: z.string().trim().min(1).max(120).optional(),
    amount: z.number().int().positive().max(100_000_000).optional(),
    phone: phoneSchema.optional(),
  })
  .strict()
  .refine((d) => d.oldEmail !== d.newEmail, {
    path: ['newEmail'],
    message: 'La nouvelle adresse doit être différente de l’ancienne.',
  });
export type RecoveryRequest = z.infer<typeof RecoveryRequestSchema>;

/** RR-2 — la même réponse, compte ou pas. `answerAt` en millisecondes epoch. */
export const RecoveryAcceptedSchema = z.object({
  numero: recoveryNumber,
  answerAt: z.number(),
});
export type RecoveryAccepted = z.infer<typeof RecoveryAcceptedSchema>;

/**
 * Ce que le client voit. Pas d'« annulée » : une demande annulée par la
 * connexion de la propriétaire (RR-9) se lit `rejected` — l'annulation seule
 * dirait que les réponses étaient justes (défaut trouvé en revue).
 */
export const RECOVERY_STATUSES = [
  'pending',
  'accepted',
  'rejected',
  'confirmed',
  'expired',
] as const;
export type RecoveryStatus = (typeof RECOVERY_STATUSES)[number];

/** `GET /identite/recuperation/:numero`. Avant l'échéance, toujours `pending`. */
export const RecoveryStatusSchema = z.object({
  numero: recoveryNumber,
  status: z.enum(RECOVERY_STATUSES),
  answerAt: z.number(),
  /** RR-6 — seulement pour `rejected`. */
  reason: z.string().optional(),
});
export type RecoveryStatusResponse = z.infer<typeof RecoveryStatusSchema>;

export const RecoveryParamsSchema = z.object({ numero: recoveryNumber }).strict();

/** `POST /identite/recuperation/:numero/confirmer`. */
export const RecoveryConfirmSchema = z.object({ code: otpCode }).strict();

export const PATHS = {
  recuperation: '/identite/recuperation',
  dossier: '/identite/recuperation/:numero',
  code: '/identite/recuperation/:numero/code',
  confirmer: '/identite/recuperation/:numero/confirmer',
} as const;

export function recoveryPath(numero: string, suite: '' | '/code' | '/confirmer' = ''): string {
  return `${PATHS.recuperation}/${encodeURIComponent(numero)}${suite}`;
}
