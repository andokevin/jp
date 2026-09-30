/** F3.5 — frais de livraison par zone. Spec : docs/specs/F3.5-frais-par-zone.md §5 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { shipping } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { enregistrerRoutesLivraison } from '../src/modules/livraison/routes.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutesLivraison(f, db, new Limiteur()),
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const [CENTRE, PERIPHERIE, REPLI] = shipping.ZONES_LIVRAISON.map((z) => z.id) as [
  string,
  string,
  string,
];
const cle = () => ({ 'idempotency-key': crypto.randomUUID() });

async function compte() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('fz') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { id: u.id, entetes: enTeteBearer(s.jetonAcces) };
}

async function vendeuse() {
  const c = await compte();
  const shop = await base.prisma.shop.create({
    data: { userId: c.id, name: 'B', slug: `fz-${crypto.randomUUID()}` },
  });
  return { ...c, shop };
}

const fixer = (entetes: Record<string, string>, rates: object[]) =>
  app.inject({
    method: 'PUT',
    url: shipping.PATHS.tarifs,
    headers: { ...entetes, ...cle() },
    payload: { rates },
  });

async function uneAdresse(userId: string, quartier: string) {
  return base.prisma.address.create({ data: { userId, libelle: 'Maison', quartier } });
}

const frais = (entetes: Record<string, string>, shopId: string, addressId: string) =>
  app.inject({
    method: 'GET',
    url: `${shipping.PATHS.frais}?shopId=${shopId}&addressId=${addressId}`,
    headers: entetes,
  });

describe('F3.5 — la grille de la boutique', () => {
  it('toutes les zones, sans tarif au départ ; puis posé, remplacé, retiré', async () => {
    const v = await vendeuse();
    const lire = async () =>
      shipping.DeliveryRatesSchema.parse(
        (
          await app.inject({ method: 'GET', url: shipping.PATHS.tarifs, headers: v.entetes })
        ).json(),
      );
    const avant = await lire();
    expect(avant.zones.map((z) => z.zoneId)).toEqual([CENTRE, PERIPHERIE, REPLI]);
    expect(avant.zones.every((z) => z.amountAriary === null)).toBe(true);
    expect(avant.zones[0]!.neighborhoods).toContain('Analakely');

    const r = await fixer(v.entetes, [
      { zoneId: CENTRE, amountAriary: 3000 },
      { zoneId: PERIPHERIE, amountAriary: 0 },
    ]);
    expect(r.statusCode).toBe(200);
    expect((await lire()).zones.map((z) => z.amountAriary)).toEqual([3000, 0, null]);

    await fixer(v.entetes, [
      { zoneId: CENTRE, amountAriary: 3500 },
      { zoneId: PERIPHERIE, amountAriary: null },
    ]);
    expect((await lire()).zones.map((z) => z.amountAriary)).toEqual([3500, null, null]);
  });

  it('une zone inconnue refuse toute la grille (400), rien n’est écrit', async () => {
    const v = await vendeuse();
    const r = await fixer(v.entetes, [
      { zoneId: CENTRE, amountAriary: 3000 },
      { zoneId: crypto.randomUUID(), amountAriary: 1000 },
    ]);
    expect(r.statusCode).toBe(400);
    expect(await base.prisma.deliveryRate.count({ where: { shopId: v.shop.id } })).toBe(0);
  });

  it('montant hors bornes : 400 ; sans boutique : BOUTIQUE_ABSENTE', async () => {
    const v = await vendeuse();
    expect((await fixer(v.entetes, [{ zoneId: CENTRE, amountAriary: 500_001 }])).statusCode).toBe(
      400,
    );
    const c = await compte();
    const r = await app.inject({ method: 'GET', url: shipping.PATHS.tarifs, headers: c.entetes });
    expect(r.json()).toMatchObject({ code: 'BOUTIQUE_ABSENTE' });
  });

  it('le nom de zone suit la langue', async () => {
    const v = await vendeuse();
    const r = await app.inject({
      method: 'GET',
      url: shipping.PATHS.tarifs,
      headers: { ...v.entetes, 'accept-language': 'mg' },
    });
    const noms = shipping.DeliveryRatesSchema.parse(r.json()).zones.map((z) => z.name);
    expect(noms).toContain(shipping.ZONES_LIVRAISON[0].mg);
  });
});

describe('F3.5 — le calcul (RZ-2, RZ-4)', () => {
  it.each([
    ['Analamahitsy', PERIPHERIE, 5000],
    ['  ANALAMAHITSY ', PERIPHERIE, 5000],
    ['Isoraka', CENTRE, 3000],
    ['Toamasina, Bazary Be', REPLI, 15000],
  ])('%s → sa zone, son tarif', async (quartier, zone, montant) => {
    const v = await vendeuse();
    await fixer(v.entetes, [
      { zoneId: CENTRE, amountAriary: 3000 },
      { zoneId: PERIPHERIE, amountAriary: 5000 },
      { zoneId: REPLI, amountAriary: 15000 },
    ]);
    const a = await compte();
    const adr = await uneAdresse(a.id, quartier);
    const r = await frais(a.entetes, v.shop.id, adr.id);
    expect(r.statusCode).toBe(200);
    const f = shipping.DeliveryFeeSchema.parse(r.json());
    expect(f).toMatchObject({ deliverable: true, zone: { id: zone }, amountAriary: montant });
    expect(JSON.stringify(r.json())).not.toContain(quartier.trim());
  });

  it('zone non tarifée : ne livre pas ici ; tarif 0 : offerte', async () => {
    const v = await vendeuse();
    await fixer(v.entetes, [{ zoneId: CENTRE, amountAriary: 0 }]);
    const a = await compte();
    const loin = await uneAdresse(a.id, 'Ivato');
    expect((await frais(a.entetes, v.shop.id, loin.id)).json()).toMatchObject({
      deliverable: false,
      zone: { id: PERIPHERIE },
    });
    const pres = await uneAdresse(a.id, 'Analakely');
    expect((await frais(a.entetes, v.shop.id, pres.id)).json()).toMatchObject({
      deliverable: true,
      amountAriary: 0,
      transitDays: 1,
    });
  });

  it('RZ-5 — l’adresse d’un autre, une supprimée, une boutique supprimée : 404', async () => {
    const v = await vendeuse();
    const a = await compte();
    const b = await compte();
    const adr = await uneAdresse(a.id, 'Isoraka');
    expect((await frais(b.entetes, v.shop.id, adr.id)).statusCode).toBe(404);
    const supprimee = await base.prisma.address.create({
      data: { userId: a.id, libelle: 'X', quartier: 'Isoraka', supprimeeLe: new Date() },
    });
    expect((await frais(a.entetes, v.shop.id, supprimee.id)).statusCode).toBe(404);
    await base.prisma.shop.update({ where: { id: v.shop.id }, data: { deletedAt: new Date() } });
    expect((await frais(a.entetes, v.shop.id, adr.id)).statusCode).toBe(404);
  });

  it('paramètres manquants : 400 ; sans compte : 401', async () => {
    const a = await compte();
    const r = await app.inject({ method: 'GET', url: shipping.PATHS.frais, headers: a.entetes });
    expect(r.statusCode).toBe(400);
    const s = await app.inject({
      method: 'GET',
      url: `${shipping.PATHS.frais}?shopId=${crypto.randomUUID()}&addressId=${crypto.randomUUID()}`,
    });
    expect(s.statusCode).toBe(401);
  });
});
