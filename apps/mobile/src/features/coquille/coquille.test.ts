import { describe, expect, it } from 'vitest';

import { LIBELLES_COQUILLE } from './libelles.js';
import { pastille, SECTIONS_MOI, textePanier } from './vue.js';

describe('pastille', () => {
  it('rien à zéro, le nombre jusqu’à neuf, « 9+ » au-delà', () => {
    expect(pastille(0)).toBeUndefined();
    expect(pastille(-1)).toBeUndefined();
    expect(pastille(1)).toBe('1');
    expect(pastille(9)).toBe('9');
    expect(pastille(10)).toBe('9+');
  });
});

describe('textePanier', () => {
  const l = LIBELLES_COQUILLE.fr;
  it('rien à annoncer sans réservation ; le singulier ; le pluriel', () => {
    expect(textePanier(l, 0)).toBeNull();
    expect(textePanier(l, 1)).toBe('1 article réservé');
    expect(textePanier(l, 3)).toBe('3 articles réservés');
    expect(textePanier(LIBELLES_COQUILLE.mg, 2)).toContain('2');
  });
});

describe('SECTIONS_MOI', () => {
  it('chaque entrée une seule fois, chaque route une seule fois', () => {
    const entrees = SECTIONS_MOI.flatMap((s) => s.entrees);
    expect(new Set(entrees.map((e) => e.cle)).size).toBe(entrees.length);
    expect(new Set(entrees.map((e) => e.route)).size).toBe(entrees.length);
  });

  it('chaque titre de section existe dans les deux langues', () => {
    for (const s of SECTIONS_MOI) {
      expect(LIBELLES_COQUILLE.fr.sections[s.titre]).toBeTruthy();
      expect(LIBELLES_COQUILLE.mg.sections[s.titre]).toBeTruthy();
    }
  });

  it('« Vendre sur JP » n’est pas parmi les achats', () => {
    const achats = SECTIONS_MOI.find((s) => s.titre === 'achats');
    expect(achats?.entrees.map((e) => e.cle)).not.toContain('boutique');
  });
});
