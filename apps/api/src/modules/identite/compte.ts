/**
 * Le compte : désactivation, suppression, anonymisation — F0.11
 *
 * Spec : `docs/specs/F0.11-suppression-compte.md`. Squelette (#24) : les
 * signatures ; la logique arrive avec #27.
 */
import type { account } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';

export const compte = {
  async etat(_db: PrismaClient, _userId: string): Promise<account.AccountStatusResponse> {
    throw new Error('F0.11 #27 — non implémenté');
  },
  async desactiver(_db: PrismaClient, _userId: string): Promise<account.AccountStatusResponse> {
    throw new Error('F0.11 #27 — non implémenté');
  },
  async reactiver(_db: PrismaClient, _userId: string): Promise<account.AccountStatusResponse> {
    throw new Error('F0.11 #27 — non implémenté');
  },
  async demanderSuppression(
    _db: PrismaClient,
    _userId: string,
    _corps: account.DeletionRequest,
  ): Promise<account.AccountStatusResponse> {
    throw new Error('F0.11 #27 — non implémenté');
  },
  async annulerSuppression(
    _db: PrismaClient,
    _userId: string,
  ): Promise<account.AccountStatusResponse> {
    throw new Error('F0.11 #27 — non implémenté');
  },
  /** Le travailleur : anonymise les comptes dont l'échéance est passée, sans blocage. */
  async anonymiserEchus(
    _db: PrismaClient,
    _maintenant: Date,
  ): Promise<{ anonymises: number; reportes: number }> {
    throw new Error('F0.11 #27 — non implémenté');
  },
};
