/** F3.5 — la grille de la vendeuse, logique pure (spec §6) */
import { describe, expect, it } from 'vitest';
import type { shipping } from '@jp/contracts';

import { LIBELLES_FRAIS } from './libelles-frais.js';
import {
  enteteZone,
  fautives,
  grilleModifiee,
  indication,
  montantDe,
  saisieDe,
} from './tarifs-vue.js';

const fr = LIBELLES_FRAIS.fr;
const zone = (
  zoneId: string,
  amountAriary: number | null,
  transitDays = 1,
): shipping.DeliveryZoneRate => ({
  zoneId,
  name: `Zone ${zoneId}`,
  neighborhoods: [],
  transitDays,
  fallback: false,
  amountAriary,
});
const ZONES = [zone('a', 3000), zone('b', null), zone('c', 0, 3)];

describe('F3.5 — la saisie', () => {
  it('lue depuis la grille : montant groupé, vide sans tarif', () => {
    const s = saisieDe(ZONES);
    expect(s['b']).toBe('');
    expect(montantDe(s['a']!)).toBe(3000);
  });

  it.each([
    ['', null],
    ['3000', 3000],
    ['3 000', 3000],
    ['0', 0],
    ['500001', undefined],
    ['-5', undefined],
    ['12,5', undefined],
    ['abc', undefined],
  ])('« %s » → %s', (texte, attendu) => {
    expect(montantDe(texte)).toBe(attendu);
  });
});

describe('F3.5 — ce qui part', () => {
  it('rien de changé : rien à envoyer', () => {
    expect(grilleModifiee(ZONES, saisieDe(ZONES))).toBeNull();
  });

  it('seules les zones changées ; vidée = retirée', () => {
    const s = { ...saisieDe(ZONES), a: '', b: '5 000' };
    expect(grilleModifiee(ZONES, s)).toEqual({
      rates: [
        { zoneId: 'a', amountAriary: null },
        { zoneId: 'b', amountAriary: 5000 },
      ],
    });
  });

  it('une saisie fautive bloque l’envoi et est signalée', () => {
    const s = { ...saisieDe(ZONES), b: '1,5' };
    expect(grilleModifiee(ZONES, s)).toBeNull();
    expect(fautives(s)).toEqual(['b']);
    expect(indication('1,5', fr)).toBe(fr.horsBornes);
  });

  it('indications et en-tête', () => {
    expect(indication('0', fr)).toBe(fr.offerte);
    expect(indication('', fr)).toBe(fr.pasIci);
    expect(indication('2000', fr)).toBeNull();
    expect(enteteZone(ZONES[2]!, fr)).toBe('Zone c · 3 jours');
    expect(enteteZone(ZONES[0]!, fr)).toBe('Zone a · 1 jour');
  });
});
