/** F1.18 — fiche enrichie : état, mesures, photos. Spec : docs/specs/F1.18-fiche-enrichie.md */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { article as contrat, storefront } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;
let jpeg: Buffer;
const ROBES = '01920000-0000-7000-8000-000000000102';
const SACS = '01920000-0000-7000-8000-000000000142';

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutesCatalogue(f, db, new Limiteur(), stockageMemoire()),
  });
  await app.ready();
  jpeg = await sharp({ create: { width: 300, height: 300, channels: 3, background: '#a33' } })
    .jpeg()
    .toBuffer();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const cle = () => ({ 'idempotency-key': crypto.randomUUID() });

async function vendeuse() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('fe') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  const entetes = enTeteBearer(s.jetonAcces);
  await app.inject({
    method: 'POST',
    url: contrat.PATHS.boutique,
    headers: { ...entetes, ...cle() },
    payload: { name: `F ${crypto.randomUUID().slice(0, 6)}` },
  });
  return entetes;
}

async function creer(entetes: Record<string, string>, extra: Record<string, unknown>) {
  const photo = await app.inject({
    method: 'POST',
    url: contrat.PATHS.photos,
    headers: { ...entetes, ...cle(), 'content-type': 'image/jpeg' },
    payload: jpeg,
  });
  return app.inject({
    method: 'POST',
    url: contrat.PATHS.articles,
    headers: { ...entetes, ...cle() },
    payload: {
      universeKey: 'mode',
      name: 'Robe wax',
      priceAriary: 50_000,
      quantity: 2,
      photoIds: [photo.json().id],
      categoryId: ROBES,
      ...extra,
    },
  });
}

const patch = (entetes: Record<string, string>, id: string, corps: Record<string, unknown>) =>
  app.inject({
    method: 'PATCH',
    url: contrat.articlePath(id),
    headers: { ...entetes, ...cle() },
    payload: corps,
  });

describe('F1.18 — état et mesures à la création (RF-1, RF-2)', () => {
  it('robe très bon état, quatre mesures : écrites, « mesuré »', async () => {
    const v = await vendeuse();
    const r = await creer(v, {
      condition: 'excellent',
      measurements: { shoulders: 38, chest: 92, waist: 74, length: 108 },
    });
    expect(r.statusCode).toBe(201);
    expect(contrat.ArticleOwnSchema.parse(r.json())).toMatchObject({
      condition: 'excellent',
      measurements: { shoulders: 38, chest: 92, waist: 74, length: 108 },
      measured: true,
    });
  });

  it('CA5 — longueur de 5 cm, poitrine de 300 cm : 400, les points fautifs nommés', async () => {
    const v = await vendeuse();
    const r = await creer(v, { measurements: { length: 5, chest: 300 } });
    expect(r.statusCode).toBe(400);
    expect(r.json()).toMatchObject({
      code: 'MESURES_INVALIDES',
      champs: { 'measurements.length': 'hors_bornes', 'measurements.chest': 'hors_bornes' },
    });
  });

  it('des mesures sans catégorie qui se mesure : 400 sans_categorie', async () => {
    const v = await vendeuse();
    const r = await creer(v, { categoryId: SACS, measurements: { length: 30 } });
    expect(r.json()).toMatchObject({ champs: { measurements: 'sans_categorie' } });
  });

  it('CA6 — sans mesure : créé et publiable', async () => {
    const v = await vendeuse();
    const r = await creer(v, {});
    expect(r.json().measured).toBe(false);
    const p = await app.inject({
      method: 'PATCH',
      url: contrat.PATHS.statut(r.json().id),
      headers: { ...v, ...cle() },
      payload: { status: 'online' },
    });
    expect(p.json().status).toBe('online');
  });
});

describe('F1.18 — modifier (D4)', () => {
  it('une catégorie qui n’accepte plus les mesures en place : 400 ; effacer puis changer : permis', async () => {
    const v = await vendeuse();
    const id = (await creer(v, { measurements: { chest: 92 } })).json().id;
    expect((await patch(v, id, { categoryId: SACS })).json()).toMatchObject({
      code: 'MESURES_INVALIDES',
      champs: { measurements: 'sans_categorie', categoryId: 'incompatible' },
    });
    const r = await patch(v, id, { categoryId: SACS, measurements: null });
    expect([r.statusCode, r.json().measured, r.json().measurements]).toEqual([200, false, null]);
  });

  it('état effacé par null ; mesures remplacées', async () => {
    const v = await vendeuse();
    const id = (await creer(v, { condition: 'good', measurements: { chest: 92 } })).json().id;
    const r = await patch(v, id, { condition: null, measurements: { waist: 70 } });
    expect(r.json()).toMatchObject({ condition: null, measurements: { waist: 70 } });
  });
});

describe('F1.18 — RF-4 : moins de 3 photos', () => {
  it('un avertissement, pas un refus', async () => {
    const v = await vendeuse();
    const r = await creer(v, {});
    expect(r.json().publishWarnings).toEqual(['few_photos']);
    expect(r.json().missingToPublish).toEqual([]);
  });
});

describe('F1.18 — la fiche publique et la grille', () => {
  it('état, mesures et « mesuré » ; même réponse avec ou sans jeton (D2)', async () => {
    const v = await vendeuse();
    const id = (
      await creer(v, { condition: 'new_with_tags', measurements: { chest: 92, waist: 74 } })
    ).json().id;
    await app.inject({
      method: 'PATCH',
      url: contrat.PATHS.statut(id),
      headers: { ...v, ...cle() },
      payload: { status: 'online' },
    });
    const sans = await app.inject({ method: 'GET', url: storefront.PATHS.article(id) });
    const avec = await app.inject({ method: 'GET', url: storefront.PATHS.article(id), headers: v });
    expect(avec.body).toBe(sans.body);
    expect(storefront.ArticlePublicSchema.parse(sans.json())).toMatchObject({
      condition: 'new_with_tags',
      measurements: { chest: 92, waist: 74 },
      measured: true,
    });
    const a = await base.prisma.article.findUniqueOrThrow({
      where: { id },
      select: { shop: { select: { slug: true } } },
    });
    const grille = (
      await app.inject({ method: 'GET', url: storefront.PATHS.articles(a.shop.slug) })
    ).json();
    expect(grille.elements[0]).toMatchObject({ id, measured: true });
  });
});
