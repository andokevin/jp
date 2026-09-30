/** F1.18 — les mesures réelles : gabarits, bornes, comparaison (RF-2, RF-5) */
import { describe, expect, it } from 'vitest';

import { avertissementsPublication } from './article.js';
import { CATEGORIES, estFeuille } from './category.js';
import {
  comparerMesures,
  estMesure,
  GABARITS,
  gabaritDe,
  MeasurementsSchema,
  memesMesures,
  normaliser,
  pointsDe,
  validerMesures,
} from './measure.js';

const ROBES = '01920000-0000-7000-8000-000000000102';
const PANTALONS = '01920000-0000-7000-8000-000000000104';
const CHAUSSURES = '01920000-0000-7000-8000-000000000132';
const SACS = '01920000-0000-7000-8000-000000000142';

describe('F1.18 — gabarits (RF-2)', () => {
  it('chaque catégorie mesurable est une feuille de la liste de référence (Mode)', () => {
    const mesurables = CATEGORIES.filter((c) => gabaritDe(c.id) !== null);
    expect(mesurables.length).toBe(14);
    for (const c of mesurables) expect(estFeuille(c.id, 'mode'), c.fr).toBe(true);
  });

  it('robe : quatre points ; pantalon : taille, hanches, longueur ; sac : aucun', () => {
    expect(pointsDe(gabaritDe(ROBES)!)).toEqual(['shoulders', 'chest', 'waist', 'length']);
    expect(pointsDe(gabaritDe(PANTALONS)!)).toEqual(['waist', 'hips', 'length']);
    expect(gabaritDe(SACS)).toBeNull();
    expect(gabaritDe(null)).toBeNull();
  });

  it('les bornes de chaque gabarit sont cohérentes', () => {
    for (const g of Object.values(GABARITS)) {
      for (const b of Object.values(g)) expect(b.min).toBeLessThan(b.max);
    }
  });
});

describe('F1.18 — validerMesures (CA5)', () => {
  it('dans les bornes : rien à redire ; sans mesure : rien non plus, même sans catégorie', () => {
    expect(validerMesures(ROBES, { chest: 92, length: 108 })).toBeNull();
    expect(validerMesures(null, {})).toBeNull();
    expect(validerMesures(null, null)).toBeNull();
  });

  it('longueur de 5 cm, poitrine de 300 cm : hors bornes', () => {
    expect(validerMesures(ROBES, { length: 5, chest: 300 })).toEqual({
      length: 'hors_bornes',
      chest: 'hors_bornes',
    });
  });

  it('un point absent du gabarit ; des mesures sans catégorie mesurable', () => {
    expect(validerMesures(CHAUSSURES, { chest: 90 })).toEqual({ chest: 'non_applicable' });
    expect(validerMesures(SACS, { length: 30 })).toBe('sans_categorie');
    expect(validerMesures(null, { length: 30 })).toBe('sans_categorie');
  });

  it('normaliser et comparer deux jeux de mesures', () => {
    expect(normaliser({})).toBeNull();
    expect(normaliser({ chest: 92 })).toEqual({ chest: 92 });
    expect(memesMesures(null, {})).toBe(true);
    expect(memesMesures({ chest: 92 }, { chest: 92 })).toBe(true);
    expect(memesMesures({ chest: 92 }, { chest: 93 })).toBe(false);
  });

  it('la forme : entiers seulement, points connus seulement', () => {
    expect(MeasurementsSchema.safeParse({ chest: 92.5 }).success).toBe(false);
    expect(MeasurementsSchema.safeParse({ bras: 40 }).success).toBe(false);
    expect(estMesure({})).toBe(false);
    expect(estMesure({ waist: 74 })).toBe(true);
  });
});

describe('F1.18 — comparerMesures (RF-5)', () => {
  it('proche, plus petit, plus grand', () => {
    expect(comparerMesures({ chest: 94, waist: 76 }, { chest: 90, waist: 74 })?.verdict).toBe(
      'proche',
    );
    expect(comparerMesures({ chest: 86, waist: 80 }, { chest: 90, waist: 74 })?.verdict).toBe(
      'plus_petit',
    );
    expect(comparerMesures({ chest: 110 }, { chest: 90 })?.verdict).toBe('plus_grand');
  });

  it('chaque ligne dit la mesure de l’acheteuse', () => {
    expect(comparerMesures({ waist: 76 }, { waist: 74 })?.lignes).toEqual([
      { cle: 'waist', article: 76, vous: 74, verdict: 'proche' },
    ]);
  });

  it('revue — un vêtement d’enfant ne se compare pas au corps de l’acheteuse', () => {
    expect(comparerMesures({ chest: 60 }, { chest: 90 }, 'child')).toBeNull();
    expect(comparerMesures({ chest: 94 }, { chest: 90 }, 'top')?.verdict).toBe('proche');
  });

  it('sans profil ou sans point commun : pas de comparaison', () => {
    expect(comparerMesures({ chest: 92 }, null)).toBeNull();
    expect(comparerMesures({ shoulders: 38, length: 100 }, { chest: 90 })).toBeNull();
    expect(comparerMesures({ chest: 92 }, { chest: null })).toBeNull();
  });
});

describe('F1.18 — RF-4, photos', () => {
  it('sous 3 photos : un avertissement, pas un manque', () => {
    expect(avertissementsPublication({ photoCount: 2 })).toEqual(['few_photos']);
    expect(avertissementsPublication({ photoCount: 3 })).toEqual([]);
  });
});
