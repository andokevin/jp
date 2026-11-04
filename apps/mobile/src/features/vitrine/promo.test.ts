/** V2-2 (F1.9) — la fin d'une promotion dite à l'acheteuse, et le prix lu. */
import { describe, expect, it } from 'vitest';

import { LIBELLES_VITRINE } from './libelles.js';
import { finPromo, prixLu } from './vue.js';

const fr = LIBELLES_VITRINE.fr;
const t0 = new Date('2026-11-04T10:00:00');

describe('finPromo', () => {
  it('le dernier jour en heures, avant en date ; finie : rien', () => {
    expect(finPromo(fr, new Date('2026-11-04T14:30:00').toISOString(), t0)).toBe(
      'Promotion : encore 5 h',
    );
    expect(finPromo(fr, new Date('2026-11-12T10:00:00').toISOString(), t0)).toBe(
      'Promotion jusqu’au 12 novembre',
    );
    expect(finPromo(fr, new Date('2026-11-04T09:00:00').toISOString(), t0)).toBeNull();
  });
});

describe('prixLu', () => {
  it('dit le prix payé, le prix d’avant et la remise', () => {
    expect(prixLu(fr, 36_000, null)).toMatch(/^36.000 Ar$/);
    expect(
      prixLu(fr, 36_000, {
        originalPriceAriary: 45_000,
        endsAt: '2026-11-12T00:00:00Z',
        percent: 20,
      }),
    ).toMatch(/^36.000 Ar, au lieu de 45.000 Ar, −20 %$/);
  });
});
