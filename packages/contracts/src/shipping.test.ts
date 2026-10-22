/** F3.5 — les zones de référence et le quartier normalisé (spec RZ-1, RZ-2) */
import { describe, expect, it } from 'vitest';

import {
  DeclaredShippingDelaySchema,
  delaiAnnonce,
  livreVers,
  normaliserQuartier,
  ZONES_LIVRAISON,
} from './shipping.js';

describe('F3.5 — normaliserQuartier', () => {
  it('revue — aucun caractère invisible ne reste (accents combinants)', () => {
    expect(normaliserQuartier('Tanà'.normalize('NFD'))).toBe('tana');
  });

  it.each([
    ['Analamahitsy', 'analamahitsy'],
    ['  ANALAMAHITSY ', 'analamahitsy'],
    ['Ambohimanarina', 'ambohimanarina'],
    ['Tanà-Isoraka', 'tanaisoraka'],
    ['67 Ha', '67ha'],
    ['67ha', '67ha'],
    ['Faravohitra,  haut', 'faravohitrahaut'],
  ])('%s → %s', (saisie, attendu) => {
    expect(normaliserQuartier(saisie)).toBe(attendu);
  });
});

describe('F3.5 — les zones de référence', () => {
  it('un seul repli, sans quartier', () => {
    const replis = ZONES_LIVRAISON.filter((z) => z.fallback);
    expect(replis).toHaveLength(1);
    expect(replis[0]!.quartiers).toEqual([]);
  });

  it('aucun quartier dans deux zones, une fois normalisé', () => {
    const tous = ZONES_LIVRAISON.flatMap((z) => z.quartiers.map(normaliserQuartier));
    expect(new Set(tous).size).toBe(tous.length);
  });

  it('identifiants et positions uniques', () => {
    expect(new Set(ZONES_LIVRAISON.map((z) => z.id)).size).toBe(ZONES_LIVRAISON.length);
    expect(new Set(ZONES_LIVRAISON.map((z) => z.position)).size).toBe(ZONES_LIVRAISON.length);
  });
});

describe('F3.5 — les schémas de tarif', () => {
  it('refuse une zone deux fois, un montant négatif ou décimal', async () => {
    const { DeliveryRatesPutSchema } = await import('./shipping.js');
    const z1 = ZONES_LIVRAISON[0].id;
    expect(
      DeliveryRatesPutSchema.safeParse({ rates: [{ zoneId: z1, amountAriary: 3000 }] }).success,
    ).toBe(true);
    expect(
      DeliveryRatesPutSchema.safeParse({ rates: [{ zoneId: z1, amountAriary: null }] }).success,
    ).toBe(true);
    for (const rates of [
      [
        { zoneId: z1, amountAriary: 1 },
        { zoneId: z1, amountAriary: 2 },
      ],
      [{ zoneId: z1, amountAriary: -1 }],
      [{ zoneId: z1, amountAriary: 1.5 }],
      [{ zoneId: z1, amountAriary: 500_001 }],
    ]) {
      expect(DeliveryRatesPutSchema.safeParse({ rates }).success).toBe(false);
    }
  });
});

describe('F5.9 — le délai annoncé (RD-2) et la date estimée (RD-3)', () => {
  const s = (
    averageShippingDelay: number | null,
    shippingDelaySample: number,
    declaredShippingDays: number | null,
  ) => ({
    averageShippingDelay,
    shippingDelaySample,
    declaredShippingDays,
  });

  it('mesuré dès 3 expéditions, en jours arrondis au-dessus', () => {
    expect(delaiAnnonce(s(50, 12, 1))).toEqual({
      hours: 50,
      days: 3,
      source: 'measured',
      sample: 12,
    });
    expect(delaiAnnonce(s(5, 3, null))?.days).toBe(1);
  });

  it('sous 3 expéditions : le délai déclaré, dit comme tel ; sinon rien', () => {
    expect(delaiAnnonce(s(10, 2, 2))).toEqual({
      hours: 48,
      days: 2,
      source: 'declared',
      sample: 2,
    });
    expect(delaiAnnonce(s(null, 0, null))).toBeNull();
  });

  it('« Livré vers le » : en jours de Madagascar (UTC+3)', () => {
    // 21 octobre, 23 h à Madagascar : c'est déjà le 21, pas le 20.
    expect(livreVers(new Date('2026-10-21T20:00:00Z'), 2, 1)).toBe('2026-10-24');
    // 21 octobre, 22 h UTC : le 22 à Madagascar.
    expect(livreVers(new Date('2026-10-21T22:00:00Z'), 0, 0)).toBe('2026-10-22');
    expect(livreVers(new Date('2026-12-30T10:00:00Z'), 1, 3)).toBe('2027-01-03');
  });

  it('le délai déclaré : 1 à 14 jours, ou `null`', () => {
    expect(DeclaredShippingDelaySchema.safeParse({ days: 14 }).success).toBe(true);
    expect(DeclaredShippingDelaySchema.safeParse({ days: null }).success).toBe(true);
    expect(DeclaredShippingDelaySchema.safeParse({ days: 15 }).success).toBe(false);
    expect(DeclaredShippingDelaySchema.safeParse({ days: 0 }).success).toBe(false);
  });
});
