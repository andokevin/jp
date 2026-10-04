/**
 * Contrat — le blocage d'un utilisateur (F0.12)
 *
 * Spec : `docs/specs/F0.12-blocage.md` §4. La ressource est la PAIRE (moi,
 * cette personne) : `PUT` pour bloquer, `DELETE` pour débloquer, tous deux
 * idempotents (RB-6, D1).
 */
import { z } from 'zod';

import { pageSchema } from './common.js';

/**
 * `:userId` de `/moi/blocages/:userId` — l'identifiant de la personne bloquée.
 *
 * Mis en minuscules : PostgreSQL lit un UUID sans égard à la casse, JavaScript
 * non. Sans cela, son propre identifiant en majuscules passait le test
 * « soi-même » et heurtait le CHECK (500), et la réponse rendait un `userId`
 * que `GET` écrit autrement (défaut trouvé en revue).
 */
export const BlockParamsSchema = z
  .object({
    userId: z
      .string()
      .uuid()
      .transform((s) => s.toLowerCase()),
  })
  .strict();
export type BlockParams = z.infer<typeof BlockParamsSchema>;

/** `PUT /moi/blocages/:userId` → 200. `blockedAt` en millisecondes epoch. */
export const BlockResponseSchema = z.object({
  userId: z.string().uuid(),
  blockedAt: z.number(),
});
export type BlockResponse = z.infer<typeof BlockResponseSchema>;

/** Une ligne de `GET /moi/blocages`. `deleted` : compte anonymisé depuis (RB-7). */
export const BlockedUserSchema = z.object({
  userId: z.string().uuid(),
  firstName: z.string().nullable(),
  deleted: z.boolean(),
  blockedAt: z.number(),
});
export type BlockedUser = z.infer<typeof BlockedUserSchema>;

export const BlockListSchema = pageSchema(BlockedUserSchema);
export type BlockList = z.infer<typeof BlockListSchema>;

export const PATHS = {
  blocages: '/moi/blocages',
  blocage: '/moi/blocages/:userId',
} as const;

/** L'adresse d'UN blocage — écrite une fois, pour que client et serveur ne divergent pas. */
export function blockPath(userId: string): string {
  return `${PATHS.blocages}/${encodeURIComponent(userId)}`;
}
