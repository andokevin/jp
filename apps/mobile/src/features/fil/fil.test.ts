/** V2-5 — le fil côté écran, sans React Native. */
import { describe, expect, it } from 'vitest';
import type { feed } from '@jp/contracts';

import { LIBELLES_FIL } from './libelles.js';
import { cleCarte, texteJour, titreCarte } from './vue.js';

const fr = LIBELLES_FIL.fr;
const boutique = { id: 's1', nom: 'Miora', slug: 'miora', logoUrl: null, verifiee: true };

describe('texteJour (heure de Madagascar)', () => {
  const maintenant = new Date('2026-11-07T10:00:00Z');
  it('aujourd’hui, hier, puis la date', () => {
    expect(texteJour(fr, '2026-11-07', maintenant)).toBe('aujourd’hui');
    expect(texteJour(fr, '2026-11-06', maintenant)).toBe('hier');
    expect(texteJour(fr, '2026-11-02', maintenant)).toBe('2 nov.');
    // 22 h UTC le 7 : déjà le 8 à Antananarivo.
    expect(texteJour(fr, '2026-11-08', new Date('2026-11-07T22:00:00Z'))).toBe('aujourd’hui');
  });
});

describe('les cartes', () => {
  const tuile = {
    id: 'a1',
    name: 'Robe',
    priceAriary: 1000,
    cover: null,
    soldOut: false,
    measured: false,
    promo: null,
  };
  it('titre et clé par type', () => {
    const n: feed.FeedItem = {
      type: 'nouveautes',
      at: '2026-11-07T10:00:00Z',
      boutique,
      jour: '2026-11-07',
      count: 12,
      articles: [tuile],
    };
    expect(titreCarte(fr, n)).toBe('12 nouveautés chez Miora');
    expect(cleCarte(n)).toBe('n:s1:2026-11-07');
    const p: feed.FeedItem = { type: 'promo', at: n.at, boutique, article: tuile };
    expect(titreCarte(fr, p)).toBe('Promotion chez Miora');
    expect(titreCarte(fr, { ...n, count: 1 })).toBe('1 nouveauté chez Miora');
  });
});
