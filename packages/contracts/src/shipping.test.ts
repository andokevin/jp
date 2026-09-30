/** F3.5 — les zones de référence et le quartier normalisé (spec RZ-1, RZ-2) */
import { describe, expect, it } from 'vitest';

import { normaliserQuartier, ZONES_LIVRAISON } from './shipping.js';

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
