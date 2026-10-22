/** Lot MVP 6 — « Mon argent » côté écran. Spec : docs/specs/F4.13-reversements.md */
import { describe, expect, it } from 'vitest';

import { ClientCatalogue } from './api.js';
import { libelleMouvement, montantArgent } from './argent-vue.js';
import { LIBELLES_ARTICLE } from './libelles.js';

const fr = LIBELLES_ARTICLE.fr;
const ID = '01920000-0000-7000-8000-000000000042';

describe('Lot MVP 6 — Mon argent (écran)', () => {
  it('les montants : signés pour un mouvement, jamais de virgule', () => {
    expect(montantArgent(48_760)).toMatch(/^48.760 Ar$/);
    expect(montantArgent(48_760, true)).toMatch(/^\+ 48.760 Ar$/);
    expect(montantArgent(-20_000, true)).toMatch(/^− 20.000 Ar$/);
  });

  it('le libellé : la vente par son numéro, le versement par sa référence', () => {
    const base = { id: ID, amountAriary: 1, at: '2026-10-21T10:00:00.000Z' };
    expect(
      libelleMouvement({ ...base, kind: 'sale', orderNumber: '1042', reference: null }, fr),
    ).toBe('Vente · #1042');
    expect(
      libelleMouvement({ ...base, kind: 'payout', orderNumber: null, reference: 'MV-77' }, fr),
    ).toBe('Versement reçu · MV-77');
    expect(
      libelleMouvement({ ...base, kind: 'other', orderNumber: null, reference: null }, fr),
    ).toBe('Autre');
  });

  it('le client : GET /boutique/argent', async () => {
    const appels: string[] = [];
    const c = new ClientCatalogue({
      base: 'https://api.test',
      language: 'fr',
      token: () => 'jeton',
      fetch: (async (url: string) => {
        appels.push(url);
        return new Response(
          JSON.stringify({ availableAriary: 0, pendingAriary: 0, paidOutAriary: 0, movements: [] }),
          { status: 200 },
        );
      }) as unknown as typeof fetch,
    });
    expect((await c.argent()).availableAriary).toBe(0);
    expect(appels).toEqual(['https://api.test/boutique/argent']);
  });
});
