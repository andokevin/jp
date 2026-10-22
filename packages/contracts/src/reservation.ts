/**
 * Contrat — la réservation temporaire du stock (F1.10)
 *
 * Spec : docs/specs/F1.10-reservation.md. Le « Je prends » : une variante
 * gardée pour une personne (compte ou invitée) le temps de payer.
 *
 * **Le client ne compte pas le temps** (RR-10) : `remainingS` est calculé
 * par le serveur à l'instant de la réponse ; l'écran décompte depuis la
 * réception (`etatMinuteur`) et se recale à chaque réponse.
 */
import { z } from 'zod';

export const RESERVATION_QUANTITY_MAX = 10;
/** RR-3 — les deux origines de la tranche 1 ; clip, story, événement viendront. */
export const RESERVATION_ORIGINS = ['catalogue', 'direct'] as const;
export type ReservationOrigin = (typeof RESERVATION_ORIGINS)[number];
export const RESERVATION_STATUSES = [
  'active',
  'queued',
  'consumed',
  'expired',
  'cancelled',
] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

/** Sous ce reste, le minuteur passe en orange (design F1.10). */
export const URGENT_S = 60;

export const ReservationCreateSchema = z
  .object({
    variantId: z.uuid(),
    quantity: z.number().int().min(1).max(RESERVATION_QUANTITY_MAX).default(1),
    origin: z.enum(RESERVATION_ORIGINS),
    liveStreamId: z.uuid().optional(),
  })
  .strict()
  .refine((r) => r.origin === 'direct' || r.liveStreamId === undefined, {
    message: 'Un direct seulement pour une réservation en direct.',
    path: ['liveStreamId'],
  });
export type ReservationCreate = z.infer<typeof ReservationCreateSchema>;

export const ReservationSchema = z.object({
  id: z.uuid(),
  variantId: z.uuid(),
  quantity: z.number().int(),
  status: z.enum(RESERVATION_STATUSES),
  origin: z.enum(RESERVATION_ORIGINS),
  /** Active : l'échéance (heure du serveur). En file ou terminée : `null`. */
  expiresAt: z.iso.datetime({ offset: true }).nullable(),
  /** RR-10 — secondes restantes à l'instant de la réponse ; `null` hors active. */
  remainingS: z.number().int().min(0).nullable(),
  /** RR-5, D3 — « 2 » pour « vous êtes 2ᵉ » ; `null` hors file. */
  position: z.number().int().min(1).nullable(),
  /** RR-8 — le temps est figé (attente de paiement, coupure). */
  suspended: z.boolean(),
});
export type Reservation = z.infer<typeof ReservationSchema>;

export interface EtatMinuteur {
  /** « 4:32 » ; vide quand suspendu (aucun chiffre qui bouge, design). */
  readonly texte: string;
  /** Les secondes affichées (0 quand suspendu) : pour le lecteur d'écran. */
  readonly resteS: number;
  readonly urgent: boolean;
  readonly fini: boolean;
  readonly suspendu: boolean;
}

/**
 * RR-10 — ce que montre le minuteur, `ecouleS` secondes après la réponse qui
 * disait `remainingS`. Suspendu : figé, sans chiffres. Jamais négatif.
 */
export function etatMinuteur(remainingS: number, ecouleS: number, suspendu: boolean): EtatMinuteur {
  if (suspendu) return { texte: '', resteS: 0, urgent: false, fini: false, suspendu: true };
  const reste = Math.max(0, Math.ceil(remainingS - Math.max(0, ecouleS)));
  const m = Math.floor(reste / 60);
  const s = String(reste % 60).padStart(2, '0');
  return {
    texte: `${m}:${s}`,
    resteS: reste,
    urgent: reste <= URGENT_S,
    fini: reste === 0,
    suspendu: false,
  };
}

export const PATHS = {
  reservations: '/reservations',
  reservation: (id: string) => `/reservations/${encodeURIComponent(id)}`,
} as const;
