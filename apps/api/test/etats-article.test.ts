/** F1.7 — les états d'un article, les catégories. Spec : docs/specs/F1.7-etats-article.md */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { article as contrat, category } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { articles } from '../src/modules/catalogue/articles.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;
let jpeg: Buffer;
const stockage = stockageMemoire();

const ROBES = '01920000-0000-7000-8000-000000000102';
const FEMME = '01920000-0000-7000-8000-000000000101';
const SOINS = '01920000-0000-7000-8000-000000000201';

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutesCatalogue(f, db, new Limiteur(), stockage),
  });
  await app.ready();
  jpeg = await sharp({
    create: { width: 200, height: 200, channels: 3, background: { r: 10, g: 10, b: 200 } },
  })
    .jpeg()
    .toBuffer();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const cle = () => ({ 'idempotency-key': crypto.randomUUID() });

async function vendeuse() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('eta') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  const entetes = enTeteBearer(s.jetonAcces);
  await app.inject({
    method: 'POST',
    url: contrat.PATHS.boutique,
    headers: { ...entetes, ...cle() },
    payload: { name: 'Chez Fara' },
  });
  return { u, entetes };
}

async function creer(entetes: Record<string, string>, extra: Record<string, unknown> = {}) {
  const p = await app.inject({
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
      priceAriary: 45_000,
      photoIds: [contrat.PhotoUploadedSchema.parse(p.json()).id],
      quantity: 2,
      categoryId: ROBES,
      ...extra,
    },
  });
}

const etat = (entetes: Record<string, string>, id: string, status: string) =>
  app.inject({
    method: 'PATCH',
    url: contrat.PATHS.statut(id),
    headers: entetes,
    payload: { status },
  });

const modifier = (entetes: Record<string, string>, id: string, patch: Record<string, unknown>) =>
  app.inject({
    method: 'PATCH',
    url: contrat.articlePath(id),
    headers: entetes,
    payload: patch,
  });

describe('F1.7 — RE-2, RE-3, RE-4, les transitions', () => {
  it('brouillon → en ligne : daté une fois ; masqué puis republié garde la date', async () => {
    const v = await vendeuse();
    const id = (await creer(v.entetes)).json().id as string;
    const r1 = await etat(v.entetes, id, 'online');
    expect(r1.statusCode).toBe(200);
    const f1 = contrat.ArticleOwnSchema.parse(r1.json());
    expect(f1.status).toBe('online');
    expect(f1.publishedAt).not.toBeNull();

    expect((await etat(v.entetes, id, 'hidden')).json().status).toBe('hidden');
    expect((await etat(v.entetes, id, 'draft')).json().status).toBe('draft');
    const f2 = contrat.ArticleOwnSchema.parse((await etat(v.entetes, id, 'online')).json());
    expect(f2.publishedAt).toBe(f1.publishedAt);
  });

  it('la première mise en ligne est signalée (premiere), pas les suivantes', async () => {
    const v = await vendeuse();
    const id = (await creer(v.entetes)).json().id as string;
    const shopId = (await base.prisma.shop.findUniqueOrThrow({ where: { userId: v.u.id } })).id;
    const a = await articles.changerEtat(base.prisma, stockage, shopId, id, 'online');
    const b = await articles.changerEtat(base.prisma, stockage, shopId, id, 'online');
    await articles.changerEtat(base.prisma, stockage, shopId, id, 'hidden');
    const c = await articles.changerEtat(base.prisma, stockage, shopId, id, 'online');
    expect([a.premiere, b.premiere, c.premiere]).toEqual([true, false, false]);
  });

  it('on ne masque pas un brouillon : 409 TRANSITION_INTERDITE', async () => {
    const v = await vendeuse();
    const id = (await creer(v.entetes)).json().id as string;
    const r = await etat(v.entetes, id, 'hidden');
    expect(r.statusCode).toBe(409);
    expect(r.json()).toMatchObject({ code: 'TRANSITION_INTERDITE' });
  });

  it('« épuisé » ne se demande pas : 400', async () => {
    const v = await vendeuse();
    const id = (await creer(v.entetes)).json().id as string;
    expect((await etat(v.entetes, id, 'sold_out')).statusCode).toBe(400);
  });

  it('RE-3 — une fiche sans catégorie ne se met pas en ligne : 409, le manque nommé', async () => {
    const v = await vendeuse();
    const id = (await creer(v.entetes, { categoryId: undefined })).json().id as string;
    const r = await etat(v.entetes, id, 'online');
    expect(r.statusCode).toBe(409);
    expect(r.json()).toMatchObject({ code: 'ARTICLE_INCOMPLET', champs: { category: 'manquant' } });
  });

  it('un univers fermé entre-temps : la mise en ligne est refusée', async () => {
    const v = await vendeuse();
    const id = (await creer(v.entetes)).json().id as string;
    await base.prisma.universe.update({ where: { key: 'mode' }, data: { isOpen: false } });
    try {
      const r = await etat(v.entetes, id, 'online');
      expect(r.json()).toMatchObject({ code: 'UNIVERS_FERME' });
    } finally {
      await base.prisma.universe.update({ where: { key: 'mode' }, data: { isOpen: true } });
    }
  });

  it('l’article d’une autre boutique : 404', async () => {
    const a = await vendeuse();
    const b = await vendeuse();
    const id = (await creer(a.entetes)).json().id as string;
    expect((await etat(b.entetes, id, 'online')).statusCode).toBe(404);
  });
});

describe('F1.7 — RE-1, « épuisé » est calculé', () => {
  it('en ligne et rien de disponible : soldOut, le statut reste online', async () => {
    const v = await vendeuse();
    const id = (await creer(v.entetes, { quantity: 0 })).json().id as string;
    const f = contrat.ArticleOwnSchema.parse((await etat(v.entetes, id, 'online')).json());
    expect([f.status, f.soldOut]).toEqual(['online', true]);
  });
});

describe('F1.7 — RE-6, RE-7, la catégorie', () => {
  it('un groupe, une catégorie d’un autre univers ou inconnue : 400 sur categoryId', async () => {
    const v = await vendeuse();
    for (const categoryId of [FEMME, SOINS, '01920000-0000-7000-8000-000000000999']) {
      const r = await creer(v.entetes, { categoryId });
      expect(r.statusCode, categoryId).toBe(400);
      expect(r.json().champs).toMatchObject({ categoryId: 'invalide' });
    }
  });

  it('en ligne, la catégorie ne s’efface pas ; en brouillon, si', async () => {
    const v = await vendeuse();
    const id = (await creer(v.entetes)).json().id as string;
    await etat(v.entetes, id, 'online');
    const r = await modifier(v.entetes, id, { categoryId: null });
    expect(r.json()).toMatchObject({ code: 'ARTICLE_INCOMPLET', champs: { category: 'manquant' } });
    await etat(v.entetes, id, 'draft');
    expect((await modifier(v.entetes, id, { categoryId: null })).json().categoryId).toBeNull();
  });
});

describe('F1.7 — D4, GET /categories', () => {
  it('public, mis en cache un jour, les catégories de l’univers demandé', async () => {
    const r = await app.inject({ method: 'GET', url: '/categories?univers=mode' });
    expect(r.statusCode).toBe(200);
    expect(r.headers['cache-control']).toBe('public, max-age=86400');
    const liste = category.CategoryListSchema.parse(r.json()).categories;
    expect(liste.length).toBe(category.categoriesDe('mode').length);
    expect(liste.every((c) => c.universeKey === 'mode')).toBe(true);
    const inconnu = await app.inject({ method: 'GET', url: '/categories?univers=lune' });
    expect(inconnu.json()).toEqual({ categories: [] });
  });

  it('les routes ouvertes du catalogue sont exactement celles-ci', () => {
    // Même garde que F0.10 : une ouverture est une décision relue.
    expect(app.routesOuvertes()).toEqual([
      'GET /a/:id (public)',
      'GET /articles/:id (public)',
      // V2-6 — les questions se lisent sans compte (une seule par fiche, publique par nature).
      'GET /articles/:id/questions (public)',
      'GET /b/:ref (public)',
      'GET /boutiques/:ref/articles (public)',
      'GET /boutiques/:ref/avis (public)',
      'GET /boutiques/:ref/directs (public)',
      'GET /boutiques/:ref/vitrine (public)',
      'GET /categories (public)',
      // V2-8 — l'aperçu d'un direct, comme /a et /b : lu par les robots de WhatsApp.
      'GET /d/:id (public)',
      // Lot B — la découverte : publique comme la vitrine, rien de personnel.
      'GET /decouverte (public)',
      // V2-8 — le lien court partagé : ouvert depuis WhatsApp, sans compte.
      'GET /p/:code (public)',
      'GET /sante (public)',
      // V2-8 — partager se fait sans compte (une invitée partage aussi).
      'POST /partages (public)',
    ]);
  });
});
