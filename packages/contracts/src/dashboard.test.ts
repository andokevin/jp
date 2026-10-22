/** F1.19 — le chiffre par origine (RC-4) */
import { describe, expect, it } from 'vitest';

import {
  completerOrigines,
  partHorsDirect,
  SALE_ORIGINS,
  TableauDeBordSchema,
} from './dashboard.js';

describe('F1.19 — part hors direct', () => {
  it('pour mille, arrondi ; null sans chiffre', () => {
    expect(partHorsDirect([])).toBeNull();
    expect(
      partHorsDirect([
        { origin: 'direct', orders: 1, revenueAriary: 30_000 },
        { origin: 'catalogue', orders: 2, revenueAriary: 70_000 },
      ]),
    ).toBe(700);
    expect(partHorsDirect([{ origin: 'direct', orders: 1, revenueAriary: 1 }])).toBe(0);
    expect(
      partHorsDirect([
        { origin: 'direct', orders: 1, revenueAriary: 2 },
        { origin: 'clip', orders: 1, revenueAriary: 1 },
      ]),
    ).toBe(333);
  });

  it('toutes les origines, à zéro si absentes, dans l’ordre', () => {
    const c = completerOrigines([{ origin: 'event', orders: 1, revenueAriary: 5 }]);
    expect(c.map((o) => o.origin)).toEqual([...SALE_ORIGINS]);
    expect(c[4]).toEqual({ origin: 'event', orders: 1, revenueAriary: 5 });
    expect(c[0]).toEqual({ origin: 'direct', orders: 0, revenueAriary: 0 });
    expect(
      TableauDeBordSchema.safeParse({
        periodeJours: 30,
        origines: c,
        total: { orders: 1, revenueAriary: 5 },
        partHorsDirectPourMille: 1000,
      }).success,
    ).toBe(true);
  });
});
