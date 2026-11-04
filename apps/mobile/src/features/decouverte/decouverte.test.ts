import { describe, expect, it } from 'vitest';
import type { discovery } from '@jp/contracts';

import { LIBELLES_DECOUVERTE } from './libelles.js';
import {
  ajouterNouveautes,
  ajouterRecente,
  basculer,
  estFiltre,
  FILTRES_VIDES,
  lirePrix,
  lireRecentes,
  nombreFiltres,
  nomCategorie,
  parDeux,
  requeteDecouverte,
} from './vue.js';

const boutique = { id: 's1', nom: 'Tiana', slug: 'tiana', logoUrl: null, verifiee: true };
const tuile = (id: string): discovery.DiscoveryTile => ({
  id,
  name: id,
  priceAriary: 1_000,
  cover: null,
  soldOut: false,
  measured: false,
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
      sizes: ['S', 'M'],
      count: null,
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

describe('V2-1 — la recherche', () => {
  it('la requête porte le texte, les filtres et le tri ; rien de vide', () => {
    expect(requeteDecouverte({ filtres: FILTRES_VIDES })).toBe('');
    expect(
      requeteDecouverte({
        categorie: 'c',
        filtres: {
          texte: ' robe ',
          tailles: ['S', 'M'],
          prixMin: null,
          prixMax: 30_000,
          etats: ['good'],
          tri: 'prix_croissant',
        },
      }),
    ).toBe('?categorie=c&q=robe&tailles=S%2CM&prixMax=30000&etats=good&tri=prix_croissant');
  });

  it('Filtres (n) compte tailles, budget, état ; le texte rend la recherche filtrée', () => {
    expect(nombreFiltres(FILTRES_VIDES)).toBe(0);
    expect(nombreFiltres({ ...FILTRES_VIDES, tailles: ['S', 'M'], prixMin: 1 })).toBe(2);
    expect(estFiltre({ ...FILTRES_VIDES, texte: ' ' })).toBe(false);
    expect(estFiltre({ ...FILTRES_VIDES, texte: 'robe' })).toBe(true);
    expect(estFiltre({ ...FILTRES_VIDES, tri: 'prix_croissant' })).toBe(false);
  });

  it('une puce bascule ; le budget se lit en chiffres', () => {
    expect(basculer(['S'], 'M')).toEqual(['S', 'M']);
    expect(basculer(['S', 'M'], 'S')).toEqual(['M']);
    expect(lirePrix('30 000')).toBe(30_000);
    expect(lirePrix('')).toBeNull();
    expect(lirePrix('3e4')).toBeNull();
  });

  it('les recherches récentes : en tête, sans doublon, huit au plus ; un magasin abîmé : vide', () => {
    expect(ajouterRecente(['robe', 'sac'], 'Sac')).toEqual(['Sac', 'robe']);
    expect(ajouterRecente(['a'], '  ')).toEqual(['a']);
    const plein = Array.from({ length: 8 }, (_, i) => `r${i}`);
    expect(ajouterRecente(plein, 'neuf')).toHaveLength(8);
    expect(lireRecentes('["a",1,"b"]')).toEqual(['a', 'b']);
    expect(lireRecentes('{')).toEqual([]);
    expect(lireRecentes(null)).toEqual([]);
  });
});
