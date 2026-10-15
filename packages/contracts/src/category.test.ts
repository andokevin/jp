/** F1.7 — la liste de référence des catégories (RE-6, D4) */
import { describe, expect, it } from 'vitest';

import {
  CATEGORIES,
  categoriesDe,
  categorie,
  CategoryListSchema,
  estFeuille,
  libelleCategorie,
} from './category.js';

const ROBES = '01920000-0000-7000-8000-000000000102';
const VETEMENTS = '01920000-0000-7000-8000-000000000100';
const SOINS = '01920000-0000-7000-8000-000000000201';

describe('F1.7 — D4, la liste', () => {
  it('des identifiants uniques et fixes, chaque parent avant ses enfants, du même univers', () => {
    const vus = new Set<string>();
    for (const c of CATEGORIES) {
      expect(vus.has(c.id)).toBe(false);
      if (c.parentId) {
        expect(vus.has(c.parentId), c.fr).toBe(true);
        expect(categorie(c.parentId)?.universeKey).toBe(c.universeKey);
      }
      vus.add(c.id);
    }
    expect(categorie(ROBES)?.fr).toBe('Robes');
  });

  it('deux niveaux seulement : un groupe n’a pas de parent', () => {
    for (const c of CATEGORIES.filter((x) => x.parentId)) {
      expect(categorie(c.parentId!)?.parentId).toBeNull();
    }
  });

  it('chaque nom existe dans les trois langues', () => {
    for (const c of CATEGORIES) {
      expect(
        [c.fr, c.mg, c.en].every((n) => n.trim().length > 0),
        c.fr,
      ).toBe(true);
    }
  });

  it('passe le schéma de la réponse', () => {
    expect(CategoryListSchema.parse({ categories: categoriesDe('mode') }).categories.length).toBe(
      categoriesDe('mode').length,
    );
  });
});

describe('F1.7 — RE-6, une feuille de son univers', () => {
  it('une feuille de Mode, pour un article de Mode', () => {
    expect(estFeuille(ROBES, 'mode')).toBe(true);
  });

  it('pas un groupe, pas un autre univers, pas un inconnu', () => {
    expect(estFeuille(VETEMENTS, 'mode')).toBe(false);
    expect(estFeuille(SOINS, 'mode')).toBe(false);
    expect(estFeuille(SOINS, 'beaute')).toBe(true);
    expect(estFeuille('01920000-0000-7000-8000-000000000999', 'mode')).toBe(false);
  });

  it('le libellé suit la langue', () => {
    const r = categorie(ROBES)!;
    expect([
      libelleCategorie(r, 'fr'),
      libelleCategorie(r, 'mg'),
      libelleCategorie(r, 'en'),
    ]).toEqual(['Robes', 'Rôba', 'Dresses']);
  });
});
