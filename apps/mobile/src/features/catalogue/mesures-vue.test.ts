/** F1.18 — la saisie des mesures côté vendeuse (design §2). */
import { describe, expect, it } from 'vitest';

import { LIBELLES_ARTICLE } from './libelles.js';
import { depuisMesures, lireMesures, mesuresValides, saisieCm } from './mesures-vue.js';

const ROBES = '01920000-0000-7000-8000-000000000102';
const PANTALONS = '01920000-0000-7000-8000-000000000104';
const SACS = '01920000-0000-7000-8000-000000000142';

describe('F1.18 — saisie des mesures', () => {
  it('chiffres seulement, trois au plus', () => {
    expect(saisieCm('92 cm')).toBe('92');
    expect(saisieCm('1234')).toBe('123');
  });

  it('lue pour la catégorie : seuls les points du gabarit partent', () => {
    const l = lireMesures({ chest: '92', hips: '100', length: '108' }, ROBES);
    expect(l.mesures).toEqual({ chest: 92, length: 108 });
    // Revue — les hanches, que la robe n'a pas, sont signalées perdues.
    expect(l.perdus).toEqual(['hips']);
    expect(mesuresValides(l)).toBe(true);
    expect(lireMesures({ waist: '74', hips: '100' }, PANTALONS).mesures).toEqual({
      waist: 74,
      hips: 100,
    });
  });

  it('hors bornes : la faute nommée, rien ne part', () => {
    const l = lireMesures({ length: '5', chest: '92' }, ROBES);
    expect(l.fautes).toEqual({ length: 'hors_bornes' });
    expect(mesuresValides(l)).toBe(false);
  });

  it('sans catégorie qui se mesure : rien n’est envoyé, la saisie est signalée', () => {
    expect(lireMesures({ length: '30' }, SACS)).toEqual({
      mesures: null,
      fautes: {},
      sansCategorie: true,
      perdus: ['length'],
    });
    expect(lireMesures({}, ROBES).mesures).toBeNull();
  });

  it('relue depuis la fiche enregistrée', () => {
    expect(depuisMesures({ chest: 92 })).toEqual({ chest: '92' });
    expect(depuisMesures(null)).toEqual({});
  });

  it('libellés : les quatre états et les cinq points dans les deux langues', () => {
    for (const lang of ['fr', 'mg'] as const) {
      expect(Object.keys(LIBELLES_ARTICLE[lang].conditions)).toHaveLength(4);
      expect(Object.keys(LIBELLES_ARTICLE[lang].points)).toHaveLength(5);
    }
  });
});
