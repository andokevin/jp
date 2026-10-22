/** F3.1 / F3.2 — le panier, projection des réservations. Spec : docs/specs/F3.1-panier.md §5 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { cart, shipping } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCommande } from '../src/modules/commande/routes.js';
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
    modules: (f, db) => enregistrerRoutesCommande(f, db, stockageMemoire('https://m.test')),
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const [CENTRE, PERIPHERIE] = shipping.ZONES_LIVRAISON.map((z) => z.id) as [string, string];

async function acheteuse() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('pan') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { id: u.id, entetes: enTeteBearer(s.jetonAcces) };
}

/** Une boutique qui encaisse, ses tarifs (zone → montant), un article à `prix`. */
async function boutique(nom: string, tarifs: Record<string, number>, prix = 10_000) {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('pv') } });
  const shop = await base.prisma.shop.create({
    data: {
      userId: u.id,
      name: nom,
      slug: `pan-${crypto.randomUUID()}`,
      verificationStatus: 'verified',
      mobileMoneyMsisdn: '0340000001',
    },
  });
  for (const [zoneId, amount] of Object.entries(tarifs)) {
    await base.prisma.deliveryRate.create({ data: { shopId: shop.id, zoneId, amount } });
  }
  const article = async (taille = 'M', stock = 5) => {
    const a = await base.prisma.article.create({
      data: {
        shopId: shop.id,
        universeKey: 'mode',
        name: `Robe ${nom}`,
        priceAriary: prix,
        status: 'online',
        publishedAt: new Date(),
      },
    });
    const v = await base.prisma.variant.create({
      data: { articleId: a.id, taille, stockQuantity: stock },
    });
    return { a, v };
  };
  return { shop, article };
}

const prendre = (userId: string, variantId: string, quantity = 1, maintenant = new Date()) =>
  reservations.reserver(
    base.prisma,
    { userId },
    { variantId, quantity, origin: 'catalogue' },
    maintenant,
  );

async function lire(entetes: Record<string, string>, adresse?: string) {
  const r = await app.inject({
    method: 'GET',
    url: adresse ? `${cart.PATHS.panier}?adresse=${adresse}` : cart.PATHS.panier,
    headers: entetes,
  });
  return {
    status: r.statusCode,
    corps: r.statusCode === 200 ? cart.CartSchema.parse(r.json()) : r.json(),
  };
}

describe('F3.1 — le groupement', () => {
  it('panier vide', async () => {
    const a = await acheteuse();
    const r = await lire(a.entetes);
    expect(r.status).toBe(200);
    expect(r.corps).toMatchObject({ groups: [], totalAriary: 0, payments: 0 });
  });

  it('trois boutiques : groupées dans l’ordre des réservations, frais par boutique et cumulés', async () => {
    const a = await acheteuse();
    const adresse = await base.prisma.address.create({
      data: { userId: a.id, libelle: 'Maison', quartier: 'Isoraka' },
    });
    const b1 = await boutique('Miora', { [CENTRE]: 3_000 }, 25_000);
    const b2 = await boutique('Hanta', { [CENTRE]: 0 }, 55_000);
    const b3 = await boutique('Lova', { [CENTRE]: 5_000 }, 12_500);
    const x1 = await b1.article('M');
    const x2 = await b2.article('L');
    const x3 = await b1.article('S');
    const x4 = await b3.article();
    await prendre(a.id, x1.v.id, 2);
    await prendre(a.id, x2.v.id);
    await prendre(a.id, x3.v.id);
    await prendre(a.id, x4.v.id, 3);

    const { status, corps } = await lire(a.entetes, adresse.id);
    expect(status).toBe(200);
    const c = corps as cart.Cart;
    expect(c.groups.map((g) => g.shop.nom)).toEqual(['Miora', 'Hanta', 'Lova']);
    expect(c.groups[0]!.lines.map((l) => [l.size, l.reservation.quantity])).toEqual([
      ['M', 2],
      ['S', 1],
    ]);
    expect(c.groups.map((g) => g.delivery)).toEqual([
      {
        status: 'livrable',
        zone: { id: CENTRE, name: 'Tana centre' },
        amountAriary: 3_000,
        transitDays: 1,
      },
      {
        status: 'livrable',
        zone: { id: CENTRE, name: 'Tana centre' },
        amountAriary: 0,
        transitDays: 1,
      },
      {
        status: 'livrable',
        zone: { id: CENTRE, name: 'Tana centre' },
        amountAriary: 5_000,
        transitDays: 1,
      },
    ]);
    expect(c).toMatchObject({
      addressId: adresse.id,
      lineCount: 4,
      subtotalAriary: 75_000 + 55_000 + 37_500,
      deliveryAriary: 8_000,
      totalAriary: 175_500,
      payments: 3,
    });
    expect(c.groups[0]!.lines[0]!.reservation.remainingS).toBeGreaterThan(1700);
  });

  it('la vignette : la première photo de l’article', async () => {
    const a = await acheteuse();
    const b = await boutique('Photo', {});
    const x = await b.article();
    await base.prisma.articlePhoto.create({
      data: { shopId: b.shop.id, articleId: x.a.id, position: 0, storageKey: 'photos/p1' },
    });
    await prendre(a.id, x.v.id);
    const c = (await lire(a.entetes)).corps as cart.Cart;
    expect(c.groups[0]!.lines[0]!.thumbUrl).toMatch(/^https:\/\/m\.test\/photos\/p1\//);
  });
});

describe('F3.2 — les frais', () => {
  it('sans adresse : frais à choisir, total inconnu, sous-total exact', async () => {
    const a = await acheteuse();
    const b = await boutique('Sans', { [CENTRE]: 3_000 }, 9_000);
    await prendre(a.id, (await b.article()).v.id, 2);
    const c = (await lire(a.entetes)).corps as cart.Cart;
    expect(c.groups[0]!.delivery).toEqual({ status: 'sansAdresse' });
    expect(c).toMatchObject({ subtotalAriary: 18_000, deliveryAriary: null, totalAriary: null });
  });

  it('une boutique sans tarif pour la zone : « ne livre pas ici », total inconnu', async () => {
    const a = await acheteuse();
    const adresse = await base.prisma.address.create({
      data: { userId: a.id, libelle: 'Maison', quartier: 'Ivandry' },
    });
    const b1 = await boutique('Livre', { [PERIPHERIE]: 4_000 });
    const b2 = await boutique('PasLa', { [CENTRE]: 3_000 });
    await prendre(a.id, (await b1.article()).v.id);
    await prendre(a.id, (await b2.article()).v.id);
    const c = (await lire(a.entetes, adresse.id)).corps as cart.Cart;
    expect(c.groups.map((g) => g.delivery.status)).toEqual(['livrable', 'nonLivrable']);
    expect(c.groups.map((g) => g.totalAriary)).toEqual([14_000, null]);
    expect(c.totalAriary).toBeNull();
  });

  it('RZ-5 — l’adresse d’un autre : 404 ; sans compte : 401 ; adresse mal formée : 400', async () => {
    const a = await acheteuse();
    const autre = await acheteuse();
    const sienne = await base.prisma.address.create({
      data: { userId: autre.id, libelle: 'Maison', quartier: 'Isoraka' },
    });
    const b = await boutique('Rz5', { [CENTRE]: 3_000 });
    await prendre(a.id, (await b.article()).v.id);
    expect((await lire(a.entetes, sienne.id)).status).toBe(404);
    expect((await lire({})).status).toBe(401);
    expect((await lire(a.entetes, 'pas-un-uuid')).status).toBe(400);
  });
});

describe('F3.1 — ce qui est dans le panier', () => {
  it('échue : absente ; en file : absente ; suspendue : présente et figée', async () => {
    const a = await acheteuse();
    const autre = await acheteuse();
    const b = await boutique('Etats', {});
    const ilYaUneHeure = new Date(Date.now() - 3_600_000);
    await prendre(a.id, (await b.article('XS')).v.id, 1, ilYaUneHeure);
    const unique = await b.article('L', 1);
    await prendre(autre.id, unique.v.id);
    const enFile = await prendre(a.id, unique.v.id);
    expect(enFile.issue).toBe('enFile');
    const suspendue = await prendre(a.id, (await b.article('M')).v.id);
    await base.prisma.$transaction((tx) => reservations.suspendre(tx, suspendue.reservation.id));

    const c = (await lire(a.entetes)).corps as cart.Cart;
    expect(c.groups.flatMap((g) => g.lines.map((l) => l.reservation.id))).toEqual([
      suspendue.reservation.id,
    ]);
    expect(c.groups[0]!.lines[0]!.reservation.suspended).toBe(true);
  });

  it('le panier d’une autre ne se voit pas ; une boutique supprimée sort du panier', async () => {
    const a = await acheteuse();
    const autre = await acheteuse();
    const b1 = await boutique('Vivante', {});
    const b2 = await boutique('Fermee', {});
    await prendre(autre.id, (await b1.article()).v.id);
    await prendre(a.id, (await b1.article()).v.id);
    await prendre(a.id, (await b2.article()).v.id);
    await base.prisma.shop.update({ where: { id: b2.shop.id }, data: { deletedAt: new Date() } });
    const c = (await lire(a.entetes)).corps as cart.Cart;
    expect(c.groups.map((g) => g.shop.nom)).toEqual(['Vivante']);
    expect(c.lineCount).toBe(1);
  });

  it('le prix affiché est le prix courant de l’article', async () => {
    const a = await acheteuse();
    const b = await boutique('Prix', {}, 10_000);
    const x = await b.article();
    await prendre(a.id, x.v.id);
    await base.prisma.article.update({ where: { id: x.a.id }, data: { priceAriary: 8_000 } });
    const c = (await lire(a.entetes)).corps as cart.Cart;
    expect(c.subtotalAriary).toBe(8_000);
  });
});
