/** F1.15 — achat immédiat depuis la fiche. Spec : docs/specs/F1.15-achat-immediat.md */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { article as contratArticle, reservation, storefront } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { enregistrerRoutesReservation } from '../src/modules/stock/routes.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => {
      enregistrerRoutesCatalogue(f, db, new Limiteur(), stockageMemoire());
      enregistrerRoutesReservation(f, db, new Limiteur());
    },
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const cle = () => ({ 'idempotency-key': crypto.randomUUID() });

async function compte(prefixe: string) {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf(prefixe) } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { u, entetes: enTeteBearer(s.jetonAcces) };
}

async function unArticle(boutique: Record<string, unknown>, article: Record<string, unknown> = {}) {
  const v = await compte('vend');
  const s = await base.prisma.shop.create({
    data: { userId: v.u.id, name: 'Miora', slug: `a-${crypto.randomUUID()}`, ...boutique },
  });
  const a = await base.prisma.article.create({
    data: {
      shopId: s.id,
      universeKey: 'mode',
      name: 'Robe',
      priceAriary: 50_000,
      status: 'online',
      publishedAt: new Date(),
      ...article,
    },
  });
  const variante = await base.prisma.variant.create({
    data: { articleId: a.id, stockQuantity: 2 },
  });
  return { vendeuse: v, shop: s, article: a, variante };
}

const ENCAISSE = { verificationStatus: 'verified', mobileMoneyMsisdn: '+261340000002' } as const;

const reserver = (entetes: Record<string, string>, variantId: string, origin = 'catalogue') =>
  app.inject({
    method: 'POST',
    url: reservation.PATHS.reservations,
    headers: { ...entetes, ...cle() },
    payload: { variantId, origin },
  });

const fiche = async (id: string) =>
  storefront.ArticlePublicSchema.parse(
    (await app.inject({ method: 'GET', url: storefront.PATHS.article(id) })).json(),
  );

describe('F1.15 — RA-3 : une boutique qui n’encaisse pas ne bloque pas de stock', () => {
  it('non vérifiée, ou vérifiée sans mobile money : 409 ENCAISSEMENT_INDISPONIBLE, rien de réservé', async () => {
    const acheteuse = await compte('ach');
    for (const b of [
      { mobileMoneyMsisdn: '+261340000003' },
      { verificationStatus: 'verified' as const },
    ]) {
      const { article, variante } = await unArticle(b);
      const r = await reserver(acheteuse.entetes, variante.id);
      expect([r.statusCode, r.json().code]).toEqual([409, 'ENCAISSEMENT_INDISPONIBLE']);
      // Même en direct : c'est le moteur qui refuse, pas la route.
      expect((await reserver(acheteuse.entetes, variante.id, 'direct')).json().code).toBe(
        'ENCAISSEMENT_INDISPONIBLE',
      );
      expect(await base.prisma.reservation.count({ where: { variantId: variante.id } })).toBe(0);
      expect(await fiche(article.id)).toMatchObject({ paymentOpen: false, buyable: true });
    }
  });

  it('revue — réservée, puis la boutique n’encaisse plus : la même demande rend l’existante', async () => {
    const acheteuse = await compte('ach');
    const { shop, variante } = await unArticle(ENCAISSE);
    const r1 = await reserver(acheteuse.entetes, variante.id);
    expect(r1.statusCode).toBe(201);
    await base.prisma.shop.update({ where: { id: shop.id }, data: { mobileMoneyMsisdn: null } });
    const r2 = await reserver(acheteuse.entetes, variante.id);
    expect([r2.statusCode, r2.json().id]).toEqual([200, r1.json().id]);
    // Une autre acheteuse, elle, est refusée.
    const autre = await compte('ach2');
    expect((await reserver(autre.entetes, variante.id)).json().code).toBe(
      'ENCAISSEMENT_INDISPONIBLE',
    );
  });

  it('revue — le numéro de mobile money ne sort jamais de la fiche', async () => {
    const { article } = await unArticle(ENCAISSE);
    const brut = await app.inject({ method: 'GET', url: storefront.PATHS.article(article.id) });
    expect(brut.body).not.toContain('261340000002');
    expect(brut.body).not.toContain('mobileMoney');
  });

  it('vérifiée avec mobile money : réservée, la fiche le dit', async () => {
    const acheteuse = await compte('ach');
    const { article, variante } = await unArticle(ENCAISSE);
    expect((await reserver(acheteuse.entetes, variante.id)).statusCode).toBe(201);
    expect(await fiche(article.id)).toMatchObject({ paymentOpen: true });
  });
});

describe('F1.15 — RA-2 : l’achat depuis la fiche, coupable', () => {
  it('coupé : visible, pas achetable depuis la fiche ; en direct, si', async () => {
    const acheteuse = await compte('ach');
    const { article, variante } = await unArticle(ENCAISSE, { directPurchaseEnabled: false });
    expect(await fiche(article.id)).toMatchObject({
      directPurchase: false,
      buyable: false,
      listed: true,
    });
    expect((await reserver(acheteuse.entetes, variante.id)).json().code).toBe(
      'RESERVATION_IMPOSSIBLE',
    );
    expect((await reserver(acheteuse.entetes, variante.id, 'direct')).statusCode).toBe(201);
  });

  it('D6 — la propriétaire le coupe et le rouvre par PATCH', async () => {
    const v = await compte('vendp');
    await app.inject({
      method: 'POST',
      url: contratArticle.PATHS.boutique,
      headers: { ...v.entetes, ...cle() },
      payload: { name: 'Ma boutique' },
    });
    const shop = await base.prisma.shop.findUniqueOrThrow({ where: { userId: v.u.id } });
    const a = await base.prisma.article.create({
      data: { shopId: shop.id, universeKey: 'mode', name: 'Robe', priceAriary: 1000 },
    });
    const patch = (directPurchase: boolean) =>
      app.inject({
        method: 'PATCH',
        url: contratArticle.articlePath(a.id),
        headers: { ...v.entetes, ...cle() },
        payload: { directPurchase },
      });
    const r = await patch(false);
    expect([r.statusCode, r.json().directPurchase]).toEqual([200, false]);
    expect((await patch(true)).json().directPurchase).toBe(true);
  });
});

describe('F1.15 — RA-7 : le délai d’expédition sur la fiche', () => {
  it('rendu en heures, `null` s’il est inconnu', async () => {
    // F5.9 — une moyenne mesurée suppose au moins 3 expéditions (`shop_delai_mesure`).
    const connu = await unArticle({
      ...ENCAISSE,
      averageShippingDelay: 50,
      shippingDelaySample: 3,
    });
    expect((await fiche(connu.article.id)).averageShippingDelayH).toBe(50);
    expect((await fiche(connu.article.id)).shippingDelay?.source).toBe('measured');
    const inconnu = await unArticle(ENCAISSE);
    expect((await fiche(inconnu.article.id)).averageShippingDelayH).toBeNull();
  });
});

describe('F1.15 — RB1 inter-canaux (US-VENTE-09), boutique qui encaisse', () => {
  it('direct et catalogue à la même milliseconde sur une pièce : une seule active', async () => {
    const { variante } = await unArticle(ENCAISSE);
    await base.prisma.variant.update({ where: { id: variante.id }, data: { stockQuantity: 1 } });
    const [a, b] = await Promise.all([compte('rb1a'), compte('rb1b')]);
    const r = await Promise.all([
      reserver(a.entetes, variante.id, 'direct'),
      reserver(b.entetes, variante.id, 'catalogue'),
    ]);
    expect(r.map((x) => x.statusCode).sort()).toEqual([201, 202]);
    const v = await base.prisma.variant.findUniqueOrThrow({ where: { id: variante.id } });
    expect(v.reservedQuantity).toBe(1);
  });
});
