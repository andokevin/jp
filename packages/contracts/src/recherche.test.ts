/** V2-1 — le contrat de la recherche, des filtres et du tri. */
import { describe, expect, it } from 'vitest';

import { DiscoveryQuerySchema, DiscoverySchema, estFiltree, motsRecherche } from './discovery.js';

describe('motsRecherche', () => {
  it('minuscules, sans accents ni ponctuation, cinq mots au plus', () => {
    expect(motsRecherche('Robe d’été !')).toEqual(['robe', 'd', 'ete']);
    expect(motsRecherche('  LÉGÈRE  ')).toEqual(['legere']);
    expect(motsRecherche('a b c d e f g')).toHaveLength(5);
    expect(motsRecherche(' -- ')).toEqual([]);
  });
});

describe('DiscoveryQuerySchema', () => {
  it('les listes de l’adresse deviennent des tableaux ; tri par défaut : récent', () => {
    const q = DiscoveryQuerySchema.parse({ tailles: 'S, M,,L', etats: 'good', prixMin: '1000' });
    expect(q).toMatchObject({
      tailles: ['S', 'M', 'L'],
      etats: ['good'],
      prixMin: 1000,
      tri: 'recent',
    });
  });

  it('refuse un état inconnu, un tri inconnu, un minimum au-dessus du maximum', () => {
    expect(DiscoveryQuerySchema.safeParse({ etats: 'cassé' }).success).toBe(false);
    expect(DiscoveryQuerySchema.safeParse({ tri: 'popularite' }).success).toBe(false);
    expect(DiscoveryQuerySchema.safeParse({ prixMin: '5000', prixMax: '1000' }).success).toBe(
      false,
    );
  });

  it('filtrée : un mot, une taille, un état ou un prix ; la catégorie seule ne compte pas', () => {
    expect(estFiltree(DiscoveryQuerySchema.parse({}))).toBe(false);
    expect(
      estFiltree(DiscoveryQuerySchema.parse({ categorie: '01920000-0000-7000-8000-000000000101' })),
    ).toBe(false);
    expect(estFiltree(DiscoveryQuerySchema.parse({ q: '  !! ' }))).toBe(false);
    expect(estFiltree(DiscoveryQuerySchema.parse({ q: 'robe' }))).toBe(true);
    expect(estFiltree(DiscoveryQuerySchema.parse({ prixMax: '30000' }))).toBe(true);
  });
});

describe('DiscoverySchema', () => {
  it('une réponse d’avant la V2-1 reste lisible', () => {
    const d = DiscoverySchema.parse({
      boutiques: [],
      categories: [],
      nouveautes: { elements: [], curseurSuivant: null },
    });
    expect(d.sizes).toEqual([]);
    expect(d.count).toBeNull();
  });
});
