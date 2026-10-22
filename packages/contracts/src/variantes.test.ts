/** F1.2 — le contrat des variantes : normalisation, ordre, cohérence (RV-1, RV-2, RV-7, RV-8) */
import { describe, expect, it } from 'vitest';

import {
  ArticleCreateSchema,
  cleVariante,
  comparerTailles,
  GRID_MAX,
  grillePath,
  libelleVariante,
  normaliserCouleur,
  normaliserTaille,
  problemeGrille,
  SIZE_ONE,
  VariantGridSchema,
} from './article.js';

describe('F1.2 — RV-1, la normalisation', () => {
  it('les tailles en lettres passent en majuscules, le reste reste tel quel', () => {
    expect(normaliserTaille(' m ')).toBe('M');
    expect(normaliserTaille('xxl')).toBe('XXL');
    expect(normaliserTaille('3xl')).toBe('3XL');
    expect(normaliserTaille('4  ans')).toBe('4 ans');
    expect(normaliserTaille('38')).toBe('38');
  });

  it('une taille vide vaut taille_unique', () => {
    expect(normaliserTaille('   ')).toBe(SIZE_ONE);
    expect(normaliserTaille('TAILLE_UNIQUE')).toBe(SIZE_ONE);
  });

  it('une couleur prend une majuscule, espaces réduits ; vide reste vide', () => {
    expect(normaliserCouleur(' bleu  CIEL ')).toBe('Bleu ciel');
    expect(normaliserCouleur('écru')).toBe('Écru');
    expect(normaliserCouleur('  ')).toBe('');
  });

  it('deux écritures de la même variante ont la même clé', () => {
    expect(cleVariante('m', 'BLEU')).toBe(cleVariante(' M ', 'bleu'));
    expect(cleVariante('M', 'Bleu')).not.toBe(cleVariante('L', 'Bleu'));
  });
});

describe('F1.2 — RV-8, l’ordre du vêtement', () => {
  it('taille unique, lettres, chiffres, puis le reste', () => {
    const tailles = [
      'Unique ado',
      '40',
      'XL',
      SIZE_ONE,
      'S',
      '3XL',
      '38',
      'XS',
      'M',
      'XXL',
      '4 ans',
    ];
    expect([...tailles].sort(comparerTailles)).toEqual([
      SIZE_ONE,
      'XS',
      'S',
      'M',
      'XL',
      'XXL',
      '3XL',
      '4 ans',
      '38',
      '40',
      'Unique ado',
    ]);
  });

  it('XXL et 2XL sont au même rang, départagés par l’écriture', () => {
    expect(comparerTailles('XXL', '3XL')).toBeLessThan(0);
    expect(Math.sign(comparerTailles('2XL', 'XXL'))).not.toBe(0);
  });
});

describe('F1.2 — le libellé d’une variante', () => {
  it('taille et couleur, l’une ou l’autre, ou un tiret', () => {
    expect(libelleVariante('M', 'Bleu')).toBe('M · Bleu');
    expect(libelleVariante(SIZE_ONE, 'Bleu')).toBe('Bleu');
    expect(libelleVariante('M', '')).toBe('M');
    expect(libelleVariante(SIZE_ONE, '')).toBe('—');
  });
});

describe('F1.2 — RV-2, une grille cohérente', () => {
  const c = (size: string, color = '') => ({ size, color });

  it('accepte une grille tailles × couleurs', () => {
    expect(problemeGrille([c('S', 'Bleu'), c('M', 'Bleu'), c('S', 'Noir')])).toBeNull();
  });

  it('refuse une grille vide, trop grande, ou un doublon', () => {
    expect(problemeGrille([])).toBe('vide');
    expect(problemeGrille(Array.from({ length: GRID_MAX + 1 }, (_, i) => c(`${i}`)))).toBe('trop');
    expect(problemeGrille([c('M', 'Bleu'), c('m', 'bleu')])).toBe('doublon');
  });

  it('refuse « M » à côté de « taille unique », une couleur à côté de « sans couleur »', () => {
    expect(problemeGrille([c('M'), c(SIZE_ONE)])).toBe('taille_partielle');
    expect(problemeGrille([c('M', 'Bleu'), c('L')])).toBe('couleur_partielle');
  });

  it('le schéma normalise, puis nomme le motif sur `variants`', () => {
    const ok = VariantGridSchema.parse({ variants: [{ size: 'm', color: 'bleu', quantity: 2 }] });
    expect(ok.variants[0]).toEqual({ size: 'M', color: 'Bleu', quantity: 2 });
    const r = VariantGridSchema.safeParse({
      variants: [
        { size: 'M', quantity: 1 },
        { size: ' m ', quantity: 2 },
      ],
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]).toMatchObject({ path: ['variants'], message: 'doublon' });
  });

  it('sans taille ni couleur : une case taille_unique', () => {
    const ok = VariantGridSchema.parse({ variants: [{ quantity: 3 }] });
    expect(ok.variants).toEqual([{ size: SIZE_ONE, color: '', quantity: 3 }]);
  });

  it('une taille trop longue est refusée après normalisation', () => {
    expect(
      VariantGridSchema.safeParse({ variants: [{ size: 'T'.repeat(21), quantity: 1 }] }).success,
    ).toBe(false);
  });
});

describe('F1.2 — RV-7, une quantité OU une grille à la création', () => {
  const base = {
    universeKey: 'mode',
    name: 'Robe',
    priceAriary: 45_000,
    photoIds: ['01920000-0000-7000-8000-0000000000a1'],
  } as const;

  it('l’une ou l’autre passe', () => {
    expect(ArticleCreateSchema.safeParse({ ...base, quantity: 2 }).success).toBe(true);
    expect(
      ArticleCreateSchema.safeParse({ ...base, variants: [{ size: 'M', quantity: 2 }] }).success,
    ).toBe(true);
  });

  it('les deux, ou aucune, sont refusées', () => {
    const deux = ArticleCreateSchema.safeParse({
      ...base,
      quantity: 2,
      variants: [{ size: 'M', quantity: 2 }],
    });
    expect(deux.error?.issues[0]).toMatchObject({ message: 'quantite_ou_grille' });
    expect(ArticleCreateSchema.safeParse(base).success).toBe(false);
  });
});

describe('F1.2 — l’adresse de la grille', () => {
  it('sous l’article', () => {
    expect(grillePath('a b')).toBe('/boutique/articles/a%20b/variantes');
  });
});
