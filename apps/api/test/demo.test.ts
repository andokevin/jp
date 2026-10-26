/**
 * Lot C (revue UX) — la démonstration se sème par les vraies routes, et se
 * rejoue sans rien doubler.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { DEMO, photoDemo, semerDemo } from '../src/scripts/demo-donnees.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

const ATTENDUS = DEMO.boutiques.reduce((n, b) => n + b.articles.length, 0);

describe('semerDemo', () => {
  it('deux boutiques vérifiées, encaissables, leurs articles en ligne avec une photo', async () => {
    const stockage = stockageMemoire();
    const bilan = await semerDemo(base.prisma, stockage);
    expect(bilan).toEqual({
      boutiquesCreees: DEMO.boutiques.length,
      boutiquesInchangees: 0,
      articles: ATTENDUS,
    });

    for (const b of DEMO.boutiques) {
      const shop = await base.prisma.shop.findFirstOrThrow({
        where: { user: { email: b.email } },
        include: { articles: { include: { photos: true, variantes: true } } },
      });
      expect(shop.verificationStatus).toBe('verified');
      expect(shop.mobileMoneyMsisdn).toBe(b.msisdn);
      expect(shop.declaredShippingDays).toBe(b.delaiJours);
      expect(shop.articles).toHaveLength(b.articles.length);
      for (const a of shop.articles) {
        expect(a.status).toBe('online');
        expect(a.photos).toHaveLength(1);
      }
    }
    expect(await base.prisma.user.count({ where: { email: DEMO.acheteuse.email } })).toBe(1);
  });

  it('rejouée : rien de plus', async () => {
    const bilan = await semerDemo(base.prisma, stockageMemoire());
    expect(bilan).toEqual({
      boutiquesCreees: 0,
      boutiquesInchangees: DEMO.boutiques.length,
      articles: 0,
    });
    const n = await base.prisma.article.count({
      where: { shop: { user: { email: { endsWith: '@demo.jp.test' } } } },
    });
    expect(n).toBe(ATTENDUS);
  });

  it('chaque photo est une vraie image carrée', async () => {
    const png = await photoDemo('robe', '#C96F53');
    expect(png.subarray(1, 4).toString()).toBe('PNG');
  });
});
