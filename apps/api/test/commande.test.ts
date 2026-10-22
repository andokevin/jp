/** F3.7 — création de commande et numéro. Spec : docs/specs/F3.7-commande.md §5 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { order, shipping } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCommande } from '../src/modules/commande/routes.js';
import { changerStatut } from '../src/modules/commande/machine.js';
import { reservations } from '../src/modules/stock/index.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) =>
      enregistrerRoutesCommande(f, db, stockageMemoire('https://m.test'), new Limiteur()),
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const CENTRE = shipping.ZONES_LIVRAISON[0].id;

async function acheteuse() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('cmd') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  const adresse = await base.prisma.address.create({
    data: { userId: u.id, libelle: 'Maison', quartier: 'Isoraka' },
  });
  return { id: u.id, entetes: enTeteBearer(s.jetonAcces), adresse: adresse.id };
}

async function boutique(o: { frais?: number | null; prix?: number } = {}) {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('cmv') } });
  const shop = await base.prisma.shop.create({
    data: {
      userId: u.id,
      name: 'Miora',
      slug: `cmd-${crypto.randomUUID()}`,
      verificationStatus: 'verified',
      mobileMoneyMsisdn: '0340000001',
    },
  });
  if (o.frais !== null) {
    await base.prisma.deliveryRate.create({
      data: { shopId: shop.id, zoneId: CENTRE, amount: o.frais ?? 3_000 },
    });
  }
  const variante = async (stock = 5) => {
    const a = await base.prisma.article.create({
      data: {
        shopId: shop.id,
        universeKey: 'mode',
        name: 'Robe wax',
        priceAriary: o.prix ?? 25_000,
        status: 'online',
        publishedAt: new Date(),
      },
    });
    return {
      article: a,
      variant: await base.prisma.variant.create({
        data: { articleId: a.id, stockQuantity: stock },
      }),
    };
  };
  return { shop, variante };
}

const prendre = (userId: string, variantId: string, quantity = 1) =>
  reservations.reserver(base.prisma, { userId }, { variantId, quantity, origin: 'catalogue' });

const commander = (
  entetes: Record<string, string>,
  corps: object,
  cle: string = crypto.randomUUID(),
) =>
  app.inject({
    method: 'POST',
    url: order.PATHS.commandes,
    headers: { ...entetes, 'idempotency-key': cle },
    payload: corps,
  });

describe('F3.7 — création', () => {
  it('201 : en attente de paiement, numéro lisible, prix, frais et commission figés, lignes liées', async () => {
    const a = await acheteuse();
    const b = await boutique({ frais: 3_000, prix: 25_000 });
    const x = await b.variante();
    const r = await prendre(a.id, x.variant.id, 2);

    const rep = await commander(a.entetes, { shopId: b.shop.id, addressId: a.adresse });
    expect(rep.statusCode).toBe(201);
    const c = order.OrderSchema.parse(rep.json());
    expect(c).toMatchObject({
      status: 'awaiting_payment',
      subtotalAriary: 50_000,
      shippingFeeAriary: 3_000,
      totalAriary: 53_000,
      addressId: a.adresse,
      shop: { id: b.shop.id, verifiee: true },
    });
    expect(c.number).toMatch(/^\d{4,}$/);
    expect(Number(c.number)).toBeGreaterThanOrEqual(1001);
    expect(c.lines).toMatchObject([
      { quantity: 2, unitPriceAriary: 25_000, lineTotalAriary: 50_000 },
    ]);

    const [ligne] = await base.prisma.orderLine.findMany({ where: { orderId: c.id } });
    expect(ligne).toMatchObject({
      reservationId: r.reservation.id,
      commissionPerMille: 80,
      paymentTermsMode: 'commission',
      shopId: b.shop.id,
    });

    // Prix figé : l'article change, la commande non.
    await base.prisma.article.update({
      where: { id: x.article.id },
      data: { priceAriary: 99_000 },
    });
    const relue = await app.inject({
      method: 'GET',
      url: order.PATHS.commande(c.id),
      headers: a.entetes,
    });
    expect(order.OrderSchema.parse(relue.json()).totalAriary).toBe(53_000);
  });

  it('même clé : même réponse ; autre clé, même panier : la même commande (200), rien de créé', async () => {
    const a = await acheteuse();
    const b = await boutique();
    await prendre(a.id, (await b.variante()).variant.id);
    const corps = { shopId: b.shop.id, addressId: a.adresse };
    const cle = crypto.randomUUID();
    const r1 = await commander(a.entetes, corps, cle);
    const r2 = await commander(a.entetes, corps, cle);
    const r3 = await commander(a.entetes, corps);
    expect(r1.statusCode).toBe(201);
    expect(r2.json()).toEqual(r1.json());
    expect(r3.statusCode).toBe(200);
    expect(r3.json().id).toBe(r1.json().id);
    expect(await base.prisma.salesOrder.count({ where: { buyerId: a.id } })).toBe(1);
  });

  it('le panier a changé : l’ancienne commande en attente est annulée, une nouvelle la remplace', async () => {
    const a = await acheteuse();
    const b = await boutique();
    await prendre(a.id, (await b.variante()).variant.id);
    const corps = { shopId: b.shop.id, addressId: a.adresse };
    const premiere = (await commander(a.entetes, corps)).json();
    await prendre(a.id, (await b.variante()).variant.id);
    const seconde = await commander(a.entetes, corps);
    expect(seconde.statusCode).toBe(201);
    expect(seconde.json().lines).toHaveLength(2);
    const avant = await base.prisma.salesOrder.findUniqueOrThrow({ where: { id: premiere.id } });
    expect(avant.status).toBe('cancelled');
  });

  it('concurrence : deux validations simultanées → une seule commande', async () => {
    const a = await acheteuse();
    const b = await boutique();
    await prendre(a.id, (await b.variante()).variant.id);
    const corps = { shopId: b.shop.id, addressId: a.adresse };
    const reps = await Promise.all([commander(a.entetes, corps), commander(a.entetes, corps)]);
    expect(reps.map((r) => r.statusCode).sort()).toEqual([200, 201]);
    expect(new Set(reps.map((r) => r.json().id)).size).toBe(1);
  });

  it('numéros uniques sous concurrence (8 acheteuses en même temps)', async () => {
    const b = await boutique();
    const gens = await Promise.all(Array.from({ length: 8 }, acheteuse));
    for (const a of gens) await prendre(a.id, (await b.variante()).variant.id);
    const reps = await Promise.all(
      gens.map((a) => commander(a.entetes, { shopId: b.shop.id, addressId: a.adresse })),
    );
    expect(reps.every((r) => r.statusCode === 201)).toBe(true);
    expect(new Set(reps.map((r) => r.json().number)).size).toBe(8);
  });
});

describe('F3.7 — refus', () => {
  it('rien de réservé : PANIER_VIDE ; pas de tarif : NE_LIVRE_PAS_ICI', async () => {
    const a = await acheteuse();
    const vide = await boutique();
    expect(
      (await commander(a.entetes, { shopId: vide.shop.id, addressId: a.adresse })).json(),
    ).toMatchObject({ code: 'PANIER_VIDE' });
    const sansTarif = await boutique({ frais: null });
    await prendre(a.id, (await sansTarif.variante()).variant.id);
    expect(
      (await commander(a.entetes, { shopId: sansTarif.shop.id, addressId: a.adresse })).json(),
    ).toMatchObject({ code: 'NE_LIVRE_PAS_ICI' });
  });

  it('une ligne en paiement : COMMANDE_EN_PAIEMENT ; boutique gelée : ENCAISSEMENT_INDISPONIBLE', async () => {
    const a = await acheteuse();
    const b = await boutique();
    const r = await prendre(a.id, (await b.variante()).variant.id);
    await base.prisma.$transaction((tx) => reservations.suspendre(tx, r.reservation.id));
    const corps = { shopId: b.shop.id, addressId: a.adresse };
    expect((await commander(a.entetes, corps)).json()).toMatchObject({
      code: 'COMMANDE_EN_PAIEMENT',
    });
    await base.prisma.shop.update({ where: { id: b.shop.id }, data: { salesFrozen: true } });
    expect((await commander(a.entetes, corps)).json()).toMatchObject({
      code: 'ENCAISSEMENT_INDISPONIBLE',
    });
  });

  it('adresse d’une autre : 404 ; corps invalide : 400 ; sans clé : refusé ; sans compte : 401', async () => {
    const a = await acheteuse();
    const autre = await acheteuse();
    const b = await boutique();
    await prendre(a.id, (await b.variante()).variant.id);
    expect(
      (await commander(a.entetes, { shopId: b.shop.id, addressId: autre.adresse })).statusCode,
    ).toBe(404);
    expect(
      (await commander(a.entetes, { shopId: b.shop.id, addressId: a.adresse, x: 1 })).statusCode,
    ).toBe(400);
    const sansCle = await app.inject({
      method: 'POST',
      url: order.PATHS.commandes,
      headers: a.entetes,
      payload: { shopId: b.shop.id, addressId: a.adresse },
    });
    expect(sansCle.statusCode).toBeGreaterThanOrEqual(400);
    expect((await commander({}, { shopId: b.shop.id, addressId: a.adresse })).statusCode).toBe(401);
  });
});

describe('F3.7 — lecture et machine', () => {
  it('la commande d’une autre : 404 ; la liste : les miennes, récentes d’abord', async () => {
    const a = await acheteuse();
    const autre = await acheteuse();
    const b1 = await boutique();
    const b2 = await boutique();
    await prendre(a.id, (await b1.variante()).variant.id);
    await prendre(a.id, (await b2.variante()).variant.id);
    const c1 = (await commander(a.entetes, { shopId: b1.shop.id, addressId: a.adresse })).json();
    const c2 = (await commander(a.entetes, { shopId: b2.shop.id, addressId: a.adresse })).json();
    expect(
      (
        await app.inject({
          method: 'GET',
          url: order.PATHS.commande(c1.id),
          headers: autre.entetes,
        })
      ).statusCode,
    ).toBe(404);
    const liste = order.OrderListSchema.parse(
      (await app.inject({ method: 'GET', url: order.PATHS.commandes, headers: a.entetes })).json(),
    );
    expect(liste.items.map((c) => c.id)).toEqual([c2.id, c1.id]);
  });

  it('changerStatut : transition non listée refusée, statut lu périmé refusé, rien d’écrit', async () => {
    const a = await acheteuse();
    const b = await boutique();
    await prendre(a.id, (await b.variante()).variant.id);
    const c = (await commander(a.entetes, { shopId: b.shop.id, addressId: a.adresse })).json();
    await expect(
      base.prisma.$transaction((tx) => changerStatut(tx, c.id, 'awaiting_payment', 'shipped')),
    ).rejects.toMatchObject({ code: 'TRANSITION_INTERDITE' });
    await expect(
      base.prisma.$transaction((tx) => changerStatut(tx, c.id, 'paid', 'preparing')),
    ).rejects.toMatchObject({ code: 'COMMANDE_MODIFIEE' });
    const lu = await base.prisma.salesOrder.findUniqueOrThrow({ where: { id: c.id } });
    expect(lu.status).toBe('awaiting_payment');
  });
});
