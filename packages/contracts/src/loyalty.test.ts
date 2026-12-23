/** V2-11 — le contrat de la fidélité : le score, les paliers, la saisie. */
import { describe, expect, it } from 'vitest';
import {
  CustomerListQuerySchema,
  manque,
  palierDe,
  PALIERS_DEFAUT,
  PATHS,
  scoreDe,
  TiersSetSchema,
} from './loyalty.js';

describe('le score et les paliers par défaut (décision du 2026-11-05)', () => {
  it('Bronze 1 commande · Argent 3 ou 100 000 Ar · Or 6 ou 300 000 Ar · VIP 12 ou 800 000 Ar', () => {
    const p = PALIERS_DEFAUT.map((t, i) => ({ ...t, rankOrder: i + 1 }));
    expect(palierDe(p, 0, 0)).toBeNull();
    expect(palierDe(p, 5_000, 1)?.rankOrder).toBe(1);
    expect(palierDe(p, 120_000, 1)?.rankOrder).toBe(2);
    expect(palierDe(p, 10_000, 6)?.rankOrder).toBe(3);
    expect(palierDe(p, 800_000, 1)?.rankOrder).toBe(4);
    expect(scoreDe({ montant: 999, commandes: 1, annulations: 0 })).toBe(10);
  });

  it('ce qui manque, sur chaque critère utilisé', () => {
    expect(manque(PALIERS_DEFAUT[1]!, 60_000, 2)).toEqual({ orders: 1, amountAriary: 40_000 });
    expect(manque(PALIERS_DEFAUT[0]!, 0, 0)).toEqual({ orders: 1, amountAriary: null });
  });
});

describe('la saisie', () => {
  it('2 à 6 paliers, noms de 30 caractères au plus, clés inconnues refusées', () => {
    const t = { name: 'Or', amountThreshold: 0, ordersThreshold: 1 };
    expect(TiersSetSchema.safeParse({ enabled: true, tiers: [t] }).success).toBe(false);
    expect(TiersSetSchema.safeParse({ enabled: true, tiers: [t, t] }).success).toBe(true);
    expect(TiersSetSchema.safeParse({ enabled: true, tiers: Array(7).fill(t) }).success).toBe(
      false,
    );
    expect(
      TiersSetSchema.safeParse({ enabled: true, tiers: [t, { ...t, name: 'x'.repeat(31) }] })
        .success,
    ).toBe(false);
    expect(TiersSetSchema.safeParse({ enabled: true, tiers: [t, t], avantage: 'x' }).success).toBe(
      false,
    );
  });

  it('la liste : tri par défaut « rang » ; inactives en nombre de jours', () => {
    expect(CustomerListQuerySchema.parse({})).toEqual({ tri: 'rang' });
    expect(CustomerListQuerySchema.parse({ inactivesJours: '90' }).inactivesJours).toBe(90);
    expect(PATHS.monPalier('miora')).toBe('/boutiques/miora/mon-palier');
    expect(PATHS.monPalier()).toBe('/boutiques/:ref/mon-palier');
  });
});

describe('V2-12 (F7.9) — le code personnel', () => {
  it('JC + six caractères sans ambiguïté ; montant et validité bornés', async () => {
    const { CODE_PERSONNEL, CodeSendSchema } = await import('./loyalty.js');
    expect(CODE_PERSONNEL.test('JCAB23CD')).toBe(true);
    expect(CODE_PERSONNEL.test('JPAB23CD')).toBe(false);
    expect(CODE_PERSONNEL.test('JCAB0CDE')).toBe(false);
    expect(CodeSendSchema.parse({ amountAriary: 5_000 })).toEqual({
      amountAriary: 5_000,
      days: 30,
    });
    expect(CodeSendSchema.safeParse({ amountAriary: 499 }).success).toBe(false);
    expect(CodeSendSchema.safeParse({ amountAriary: 5_000, days: 91 }).success).toBe(false);
  });
});
