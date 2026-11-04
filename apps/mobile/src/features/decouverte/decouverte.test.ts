import { describe, expect, it } from 'vitest';
import type { discovery } from '@jp/contracts';

import { LIBELLES_DECOUVERTE } from './libelles.js';
import { ajouterNouveautes, nomCategorie, parDeux, requeteDecouverte } from './vue.js';

const boutique = { id: 's1', nom: 'Tiana', slug: 'tiana', logoUrl: null, verifiee: true };
const tuile = (id: string): discovery.DiscoveryTile => ({
  id,
  name: id,
  priceAriary: 1_000,
  cover: null,
  soldOut: false,
  measured: false,
  promo: null,
  boutique,
});

describe('requeteDecouverte', () => {
  it('rien d’absent n’est écrit', () => {
    expect(requeteDecouverte({})).toBe('');
    expect(requeteDecouverte({ categorie: null, curseur: null })).toBe('');
    expect(requeteDecouverte({ categorie: 'c', curseur: 'x', taille: 10 })).toBe(
      '?categorie=c&curseur=x&taille=10',
    );
  });
});

describe('ajouterNouveautes', () => {
  it('garde boutiques et catégories, ajoute sans doubler, prend le nouveau curseur', () => {
    const avant: discovery.Discovery = {
      boutiques: [{ boutique, articleCount: 2, covers: [] }],
      categories: [{ id: 'c', fr: 'Femme', mg: 'Vehivavy', articleCount: 2 }],
      nouveautes: { elements: [tuile('a'), tuile('b')], curseurSuivant: 'k1' },
    };
    const apres = ajouterNouveautes(avant, {
      elements: [tuile('b'), tuile('c')],
      curseurSuivant: null,
    });
    expect(apres.boutiques).toBe(avant.boutiques);
    expect(apres.categories).toBe(avant.categories);
    expect(apres.nouveautes.elements.map((t) => t.id)).toEqual(['a', 'b', 'c']);
    expect(apres.nouveautes.curseurSuivant).toBeNull();
  });
});

describe('nomCategorie et parDeux', () => {
  it('le nom dans la langue de l’écran ; les vignettes deux par deux', () => {
    const c = { id: 'c', fr: 'Femme', mg: 'Vehivavy', articleCount: 1 };
    expect(nomCategorie(c, 'fr')).toBe('Femme');
    expect(nomCategorie(c, 'mg')).toBe('Vehivavy');
    expect(parDeux([1, 2, 3])).toEqual([
      [1, 2],
      [3, null],
    ]);
  });

  it('les deux langues ont les mêmes libellés', () => {
    expect(Object.keys(LIBELLES_DECOUVERTE.mg).sort()).toEqual(
      Object.keys(LIBELLES_DECOUVERTE.fr).sort(),
    );
  });
});
