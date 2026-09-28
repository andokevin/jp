/**
 * F0.3 — la récupération de compte : demande, lecture, code, confirmation.
 * Spec : `docs/specs/F0.3-recuperation.md`.
 */
import type { auth, recovery } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';

export const recuperation = {
  /** RR-2 — enregistre et décide ; rend toujours `{ numero, answerAt }`. */
  async demander(
    _db: PrismaClient,
    _demande: recovery.RecoveryRequest,
    _maintenant: number = Date.now(),
  ): Promise<recovery.RecoveryAccepted> {
    throw new Error('F0.3 — demander : issue #523');
  },

  /** RR-4 — `pending` tant que l'échéance n'est pas passée. */
  async lire(
    _db: PrismaClient,
    _numero: string,
    _maintenant: number = Date.now(),
  ): Promise<recovery.RecoveryStatusResponse> {
    throw new Error('F0.3 — lire : issue #523');
  },

  /** RR-7 — un code à la nouvelle adresse, pour une demande acceptée seulement. */
  async envoyerCode(_db: PrismaClient, _numero: string): Promise<void> {
    throw new Error('F0.3 — envoyerCode : issue #523');
  },

  /** RR-7 — code juste : adresse changée, sessions coupées, session ouverte. */
  async confirmer(
    _db: PrismaClient,
    _numero: string,
    _code: string,
  ): Promise<auth.SessionResponse> {
    throw new Error('F0.3 — confirmer : issue #523');
  },

  /** RR-9 — la vraie propriétaire s'est connectée : ses demandes ouvertes tombent. */
  async annulerSurConnexion(_db: PrismaClient, _userId: string): Promise<number> {
    throw new Error('F0.3 — annulerSurConnexion : issue #523');
  },
};
