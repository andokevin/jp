/** V2-2 — les règles partagées de la promotion (F1.9) et du lot (F1.3). */
import { describe, expect, it } from 'vitest';
import {
  ArticleBatchSchema,
  ArticlePromoSetSchema,
  BATCH_MAX,
  problemeFinPromo,
  problemePromo,
  remisePourcent,
} from './article.js';

describe('remisePourcent', () => {
  it('arrondit au pour cent entier ; 0 sans baisse', () => {
    expect(remisePourcent(65_000, 50_000)).toBe(23);
    expect(remisePourcent(45_000, 36_000)).toBe(20);
    expect(remisePourcent(10_000, 10_000)).toBe(0);
    expect(remisePourcent(10_000, 12_000)).toBe(0);
    expect(remisePourcent(0, 0)).toBe(0);
  });
});

describe('problemePromo', () => {
  it('pas moins cher, remise sous 5 %, au-delà de 90 %', () => {
    expect(problemePromo(10_000, 10_000)).toBe('pas_moins_cher');
    expect(problemePromo(10_000, 9_600)).toBe('remise_faible');
    expect(problemePromo(10_000, 9_500)).toBeNull();
    expect(problemePromo(10_000, 1_000)).toBeNull();
    expect(problemePromo(10_000, 900)).toBe('remise_forte');
  });
});

describe('problemeFinPromo', () => {
  const t0 = new Date('2026-11-04T10:00:00Z');
  const plus = (h: number) => new Date(t0.getTime() + h * 3_600_000);
  it('une heure au moins, trente jours au plus, cinq minutes de grâce', () => {
    expect(problemeFinPromo(plus(0.5), t0)).toBe('trop_tot');
    expect(problemeFinPromo(plus(0.95), t0)).toBeNull();
    expect(problemeFinPromo(plus(24 * 30), t0)).toBeNull();
    expect(problemeFinPromo(plus(24 * 30 + 1), t0)).toBe('trop_tard');
  });
});

describe('schémas', () => {
  it('la promotion : un prix et une fin datée, rien d’autre', () => {
    expect(
      ArticlePromoSetSchema.safeParse({ priceAriary: 5_000, endsAt: '2026-11-05T10:00:00Z' })
        .success,
    ).toBe(true);
    expect(
      ArticlePromoSetSchema.safeParse({
        priceAriary: 5_000,
        endsAt: '2026-11-05T10:00:00Z',
        originalPriceAriary: 9_000,
      }).success,
    ).toBe(false);
  });

  it('le lot : quantité 1 par défaut, sans doublon, trente photos au plus', () => {
    const id = () => crypto.randomUUID();
    const base = { universeKey: 'mode', priceAriary: 10_000 } as const;
    expect(ArticleBatchSchema.parse({ ...base, photoIds: [id()] }).quantity).toBe(1);
    const un = id();
    expect(ArticleBatchSchema.safeParse({ ...base, photoIds: [un, un] }).success).toBe(false);
    expect(
      ArticleBatchSchema.safeParse({
        ...base,
        photoIds: Array.from({ length: BATCH_MAX + 1 }, id),
      }).success,
    ).toBe(false);
  });
});
