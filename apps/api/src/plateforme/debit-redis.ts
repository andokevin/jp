/**
 * F0.14 (D2) — le magasin de débit Redis : un ensemble trié par clé, un
 * script Lua pour le « tout ou rien » atomique entre instances de l'API.
 *
 * Redis n'est pas autorité : sa perte rouvre le débit (quelques courriels de
 * trop). Le compteur de tentatives de saisie, lui, reste en base.
 */
import type { Redis } from 'ioredis';

import type { EntreeDebit, MagasinDebit } from './debit.js';

export class MagasinDebitRedis implements MagasinDebit {
  constructor(private readonly redis: Redis) {}

  async incrementer(
    _cle: string,
    _fenetreMs: number,
  ): Promise<{ compte: number; expireDansMs: number }> {
    void this.redis;
    throw new Error('F0.14 — magasin Redis : issue #33');
  }

  async reinitialiser(_cle: string): Promise<void> {
    throw new Error('F0.14 — magasin Redis : issue #33');
  }

  async consommer(
    _entrees: readonly EntreeDebit[],
    _maintenant: number,
  ): Promise<{ readonly refusee: number | null; readonly attendreMs: number }> {
    throw new Error('F0.14 — magasin Redis : issue #33');
  }
}
