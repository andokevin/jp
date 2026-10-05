/** F1.1 — le contrat de l'article : règles partagées et bornes (RA-2, RA-3, RA-6, D1) */
import { describe, expect, it } from 'vitest';

import {
  ArticleCreateSchema,
  ArticleExpressSchema,
  ArticlePatchSchema,
  missingToPublish,
  PHOTOS_MAX,
  PRICE_MAX_ARIARY,
  slugDe,
} from './article.js';

const PHOTO = '01920000-0000-7000-8000-0000000000a1';
const base = {
  universeKey: 'mode',
  name: 'Robe wax',
  priceAriary: 45_000,
  photoIds: [PHOTO],
  quantity: 2,
} as const;

describe('F1.1 — D1, le lien de la boutique', () => {
  it('minuscules, sans accent, des tirets', () => {
    expect(slugDe('Chez Hanta — Wax & Co')).toBe('chez-hanta-wax-co');
    expect(slugDe('  Élégance  Malgache  ')).toBe('elegance-malgache');
  });

  it('un nom sans lettre ni chiffre rend une chaîne vide (le serveur choisit un repli)', () => {
    expect(slugDe('— & —')).toBe('');
  });

  it('borné à 48 caractères, sans tiret final', () => {
    const s = slugDe('a'.repeat(47) + ' bcd');
    expect(s.length).toBeLessThanOrEqual(48);
    expect(s.endsWith('-')).toBe(false);
  });
});

describe('F1.1 — RA-2, ce qui manque pour publier (R-A1)', () => {
  it('rien ne manque à une fiche complète', () => {
    expect(
      missingToPublish({ photoCount: 1, name: 'Robe', priceAriary: 1000, categoryId: 'c' }),
    ).toEqual([]);
  });

  it('dans l’ordre de la fiche', () => {
    expect(
      missingToPublish({ photoCount: 0, name: ' ', priceAriary: null, categoryId: null }),
    ).toEqual(['photo', 'name', 'price', 'category']);
  });
});

describe('F1.1 — RA-3 et RA-6, les bornes', () => {
  it('un article complet passe', () => {
    expect(ArticleCreateSchema.safeParse(base).success).toBe(true);
  });

  it('le prix est un entier entre 100 et 50 millions d’ariary', () => {
    for (const p of [99, 45_000.5, PRICE_MAX_ARIARY + 1]) {
      expect(ArticleCreateSchema.safeParse({ ...base, priceAriary: p }).success, String(p)).toBe(
        false,
      );
    }
  });

  it('de 1 à 8 photos, sans doublon', () => {
    expect(ArticleCreateSchema.safeParse({ ...base, photoIds: [] }).success).toBe(false);
    expect(ArticleCreateSchema.safeParse({ ...base, photoIds: [PHOTO, PHOTO] }).success).toBe(
      false,
    );
    const neuf = Array.from(
      { length: PHOTOS_MAX + 1 },
      (_, i) => `01920000-0000-7000-8000-0000000000${(0xb0 + i).toString(16)}`,
    );
    expect(ArticleCreateSchema.safeParse({ ...base, photoIds: neuf }).success).toBe(false);
  });

  it('un univers inconnu ou un champ en trop est refusé', () => {
    expect(ArticleCreateSchema.safeParse({ ...base, universeKey: 'auto' }).success).toBe(false);
    expect(ArticleCreateSchema.safeParse({ ...base, couleur: 'bleu' }).success).toBe(false);
  });

  it('RA-4 — l’express : trois champs et l’univers', () => {
    expect(
      ArticleExpressSchema.safeParse({
        universeKey: 'mode',
        photoId: PHOTO,
        priceAriary: 5000,
        quantity: 1,
      }).success,
    ).toBe(true);
    expect(ArticleExpressSchema.safeParse({ photoId: PHOTO, priceAriary: 5000 }).success).toBe(
      false,
    );
  });

  it('une modification vide est refusée ; `null` efface un facultatif', () => {
    expect(ArticlePatchSchema.safeParse({}).success).toBe(false);
    expect(ArticlePatchSchema.safeParse({ brand: null }).success).toBe(true);
    expect(ArticlePatchSchema.safeParse({ name: null }).success).toBe(false);
  });
});
