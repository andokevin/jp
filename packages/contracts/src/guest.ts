/**
 * Contrat — la session invitée (F0.10)
 *
 * Spec : `docs/specs/F0.10-invite.md` §4. Une session invitée porte une
 * réservation posée AVANT l'inscription (RI-3) ; elle est reprise par le
 * compte ouvert ensuite (RI-4).
 */
import { z } from 'zod';

/** RI-6 — 24 h : l'inscription la plus lente, pas un jeton valable indéfiniment. */
export const GUEST_SESSION_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Le jeton remis à l'invité : 32 octets aléatoires en base64url, 43 caractères
 * sans remplissage — la même forme que le secret d'une session de compte.
 * Le serveur n'en garde que l'empreinte (D1).
 */
export const guestToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/, {
  message: 'Le jeton invité est mal formé.',
});

/** `POST /invites` → 201. `expiresAt` en millisecondes epoch, comme `SessionResponse`. */
export const GuestSessionResponseSchema = z.object({
  guestToken,
  expiresAt: z.number(),
});
export type GuestSessionResponse = z.infer<typeof GuestSessionResponseSchema>;

export const PATHS = { invites: '/invites' } as const;
