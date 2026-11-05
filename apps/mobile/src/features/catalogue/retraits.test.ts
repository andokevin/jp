import { describe, expect, it } from 'vitest';
import type { payment } from '@jp/contracts';

import {
  blocageRetrait,
  fauteMontant,
  lireMontant,
  statutRetrait,
  texteFaute,
} from './argent-vue.js';
import { LIBELLES_ARTICLE } from './libelles.js';

const l = LIBELLES_ARTICLE.fr;
const regles = { minimumAriary: 5000, delayHours: 48, allowed: true, destination: '034 •• ••• 23' };
const retrait = (x: Partial<payment.Withdrawal>): payment.Withdrawal => ({
  id: '00000000-0000-4000-8000-000000000001',
  amountAriary: 20_000,
  status: 'requested',
  destination: '034 •• ••• 23',
  reference: null,
  refusedReason: null,
  requestedAt: '2026-11-03T08:00:00.000Z',
  closedAt: null,
  ...x,
});

describe('blocageRetrait', () => {
  it('non vérifiée, retrait en cours, sous le minimum — sinon proposé', () => {
    const liste = (r: Partial<payment.WithdrawalList>): payment.WithdrawalList => ({
      rules: regles,
      pending: null,
      items: [],
      ...r,
    });
    expect(blocageRetrait(30_000, liste({ rules: { ...regles, allowed: false } }))).toBe(
      'nonVerifiee',
    );
    expect(blocageRetrait(30_000, liste({ pending: retrait({}) }))).toBe('enCours');
    expect(blocageRetrait(4_999, liste({}))).toBe('sousMinimum');
    expect(blocageRetrait(5_000, liste({}))).toBeNull();
  });
});

describe('le montant saisi', () => {
  it('lu avec ses espaces, points ou « Ar » ; rien d’entier : null', () => {
    expect(lireMontant('25 000')).toBe(25_000);
    expect(lireMontant('25.000 Ar')).toBe(25_000);
    expect(lireMontant('25 000')).toBe(25_000);
    expect(lireMontant('')).toBeNull();
    expect(lireMontant('12,5')).toBeNull();
    expect(lireMontant('-3')).toBeNull();
  });

  it('les fautes, et leur phrase avec le montant', () => {
    expect(fauteMontant(null, 30_000, 5_000)).toBe('vide');
    expect(fauteMontant(4_000, 30_000, 5_000)).toBe('sousMinimum');
    expect(fauteMontant(30_001, 30_000, 5_000)).toBe('auDela');
    expect(fauteMontant(30_000, 30_000, 5_000)).toBeNull();
    expect(texteFaute('auDela', 30_000, 5_000, l)).toMatch(/30.000 Ar/);
    expect(texteFaute('sousMinimum', 30_000, 5_000, l)).toMatch(/5.000 Ar/);
  });
});

describe('statutRetrait', () => {
  it('versé avec sa référence, refusé avec son motif, demandé seul', () => {
    expect(statutRetrait(retrait({ status: 'paid', reference: 'MP-1' }), l)).toBe('Versé · MP-1');
    expect(statutRetrait(retrait({ status: 'refused', refusedReason: 'Injoignable' }), l)).toBe(
      'Refusé · Injoignable',
    );
    expect(statutRetrait(retrait({}), l)).toBe('Demandé');
  });

  it('les deux langues ont les libellés des retraits', () => {
    for (const k of [
      'retirerArgent',
      'retirerDelai',
      'retraitEnCours',
      'retraitImpossible',
    ] as const) {
      expect(LIBELLES_ARTICLE.mg[k]).toBeTruthy();
    }
  });
});
