/** F1.6 — le contrat du stock : état, motifs, bornes (RS-2, RS-3, RS-4, RS-6) */
import { describe, expect, it } from 'vitest';

import {
  motifCoherent,
  motifParDefaut,
  StockSetSchema,
  stockState,
  StockThresholdSchema,
  variantePath,
} from './stock.js';

describe('F1.6 — RS-2, l’état d’une variante', () => {
  it('rupture à zéro disponible, bas au seuil ou dessous, ok sinon', () => {
    expect(stockState(0, 0)).toBe('out');
    expect(stockState(-1, 3)).toBe('out');
    expect(stockState(2, 2)).toBe('low');
    expect(stockState(3, 2)).toBe('ok');
    expect(stockState(1, 0)).toBe('ok');
  });
});

describe('F1.6 — RS-3, le motif suit le sens', () => {
  it('un réassort monte, une perte descend, une correction va dans les deux sens', () => {
    expect(motifCoherent('reassort', 2)).toBe(true);
    expect(motifCoherent('reassort', -1)).toBe(false);
    expect(motifCoherent('perte', -1)).toBe(true);
    expect(motifCoherent('perte', 1)).toBe(false);
    expect(motifCoherent('correction', -3)).toBe(true);
    expect(motifCoherent('perte', 0)).toBe(true);
  });

  it('l’écran propose réassort en montant, correction en descendant', () => {
    expect(motifParDefaut(1)).toBe('reassort');
    expect(motifParDefaut(-1)).toBe('correction');
  });

  it('le schéma refuse un motif incohérent sur `reason`', () => {
    const r = StockSetSchema.safeParse({ quantity: 2, expectedStock: 5, reason: 'reassort' });
    expect(r.error?.issues[0]).toMatchObject({ path: ['reason'], message: 'incoherent' });
    expect(
      StockSetSchema.safeParse({ quantity: 6, expectedStock: 5, reason: 'reassort' }).success,
    ).toBe(true);
  });
});

describe('F1.6 — bornes', () => {
  it('un seuil de 0 à 9 999, entier', () => {
    expect(StockThresholdSchema.safeParse({ threshold: 0 }).success).toBe(true);
    expect(StockThresholdSchema.safeParse({ threshold: 10_000 }).success).toBe(false);
    expect(StockThresholdSchema.safeParse({ threshold: 1.5 }).success).toBe(false);
  });

  it('l’adresse d’une variante', () => {
    expect(variantePath('a b')).toBe('/boutique/stock/a%20b');
  });
});
