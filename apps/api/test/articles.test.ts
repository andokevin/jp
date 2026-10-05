/** F1.1 — ouvrir sa boutique, envoyer des photos, créer un article. Spec : docs/specs/F1.1-article.md */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { article as contrat } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { nomProvisoire } from '../src/modules/catalogue/articles.js';
import { reduire } from '../src/modules/catalogue/photos.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;
const stockage = stockageMemoire();
let jpeg: Buffer;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutesCatalogue(f, db, new Limiteur(), stockage),
  });
  await app.ready();
  // Une photo de téléphone, pas carrée : le serveur doit recadrer.
  jpeg = await sharp({
    create: { width: 1200, height: 900, channels: 3, background: { r: 200, g: 40, b: 60 } },
  })
    .jpeg()
    .toBuffer();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const cle = () => ({ 'idempotency-key': crypto.randomUUID() });

async function compte() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('art') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { u, entetes: enTeteBearer(s.jetonAcces) };
}

async function vendeuse(nom = 'Chez Hanta') {
  const c = await compte();
  const r = await app.inject({
    method: 'POST',
    url: contrat.PATHS.boutique,
    headers: { ...c.entetes, ...cle() },
    payload: { name: nom },
  });
  expect(r.statusCode).toBe(201);
  return { ...c, boutique: contrat.ShopOwnSchema.parse(r.json()) };
}

const envoyerPhoto = (entetes: Record<string, string>, octets = jpeg, type = 'image/jpeg') =>
  app.inject({
    method: 'POST',
    url: contrat.PATHS.photos,
    headers: { ...entetes, ...cle(), 'content-type': type },
    payload: octets,
  });

async function photo(entetes: Record<string, string>): Promise<string> {
  const r = await envoyerPhoto(entetes);
  expect(r.statusCode).toBe(201);
  return contrat.PhotoUploadedSchema.parse(r.json()).id;
}

const creer = (entetes: Record<string, string>, corps: Record<string, unknown>, k = cle()) =>
  app.inject({
    method: 'POST',
    url: contrat.PATHS.articles,
    headers: { ...entetes, ...k },
    payload: corps,
  });

const corps = (photoIds: string[], extra: Record<string, unknown> = {}) => ({
  universeKey: 'mode',
  name: 'Robe wax',
  priceAriary: 45_000,
  photoIds,
  quantity: 3,
  ...extra,
});

describe('F1.1 — RA-1, la boutique', () => {
  it('s’ouvre une fois, avec le lien calculé par le contrat (D1)', async () => {
    const v = await vendeuse('Élégance Malgache');
    expect(v.boutique.slug).toBe('elegance-malgache');
    const encore = await app.inject({
      method: 'POST',
      url: contrat.PATHS.boutique,
      headers: { ...v.entetes, ...cle() },
      payload: { name: 'Autre nom' },
    });
    expect(encore.statusCode).toBe(200);
    expect(encore.json()).toEqual(v.boutique);
  });

  it('un lien déjà pris reçoit un suffixe', async () => {
    const [a, b] = [await vendeuse('Doublon'), await vendeuse('Doublon')];
    expect(a.boutique.slug).toBe('doublon');
    expect(b.boutique.slug).toMatch(/^doublon-[a-z0-9]{4}$/);
  });

  it('DP-02 — un compte qui a acheté n’ouvre pas de boutique', async () => {
    const c = await compte();
    await base.prisma.salesOrder.create({
      data: {
        numero: `JP-${crypto.randomUUID().slice(0, 8)}`,
        buyerId: c.u.id,
        universeKey: 'mode',
        subtotal: 1000,
        total: 1000,
      },
    });
    const r = await app.inject({
      method: 'POST',
      url: contrat.PATHS.boutique,
      headers: { ...c.entetes, ...cle() },
      payload: { name: 'Nope' },
    });
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('COMPTE_ACHETEUR');
  });

  it('sans boutique : GET 404, les routes /boutique/* 403', async () => {
    const c = await compte();
    expect(
      (await app.inject({ method: 'GET', url: contrat.PATHS.boutique, headers: c.entetes }))
        .statusCode,
    ).toBe(404);
    const r = await app.inject({ method: 'GET', url: contrat.PATHS.articles, headers: c.entetes });
    expect(r.statusCode).toBe(403);
    expect(r.json().code).toBe('BOUTIQUE_ABSENTE');
  });

  it('sans session : 401', async () => {
    const r = await app.inject({ method: 'GET', url: contrat.PATHS.articles });
    expect(r.statusCode).toBe(401);
  });
});

describe('F1.1 — RA-5, les photos', () => {
  it('trois WebP carrés, jamais l’original', async () => {
    const tailles = await reduire(jpeg);
    for (const [nom, cote] of Object.entries(contrat.PHOTO_SIZES)) {
      const meta = await sharp(tailles[nom as contrat.PhotoSize]).metadata();
      expect([meta.format, meta.width, meta.height], nom).toEqual(['webp', cote, cote]);
    }
  });

  it('envoyée : trois fichiers dans le stockage, une ligne sans article', async () => {
    const v = await vendeuse();
    const r = await envoyerPhoto(v.entetes);
    expect(r.statusCode).toBe(201);
    const recue = contrat.PhotoUploadedSchema.parse(r.json());
    expect(recue.urls.list).toMatch(/\/480\.webp$/);
    const ligne = await base.prisma.articlePhoto.findUniqueOrThrow({ where: { id: recue.id } });
    expect([ligne.articleId, ligne.shopId]).toEqual([null, v.boutique.id]);
    for (const cote of [160, 480, 1080]) {
      expect(stockage.fichiers.has(`${ligne.storageKey}/${cote}.webp`)).toBe(true);
    }
  });

  it('des octets qui ne sont pas une image : 400 PHOTO_INVALIDE', async () => {
    const v = await vendeuse();
    const r = await envoyerPhoto(v.entetes, Buffer.from('pas une image'));
    expect(r.statusCode).toBe(400);
    expect(r.json().code).toBe('PHOTO_INVALIDE');
  });

  it('un type non annoncé est refusé avant d’être lu', async () => {
    const v = await vendeuse();
    const r = await envoyerPhoto(v.entetes, jpeg, 'image/gif');
    expect(r.statusCode).toBe(415);
  });
});

describe('F1.1 — RA-2, RA-7, créer un article', () => {
  it('un brouillon, une variante taille_unique, une entrée en stock, les photos dans l’ordre', async () => {
    const v = await vendeuse();
    const [p1, p2] = [await photo(v.entetes), await photo(v.entetes)];
    const r = await creer(v.entetes, corps([p2, p1], { brand: 'Wax & Co' }));
    expect(r.statusCode).toBe(201);
    const fiche = contrat.ArticleOwnSchema.parse(r.json());
    expect(fiche.status).toBe('draft');
    expect(fiche.photos.map((p) => p.id)).toEqual([p2, p1]);
    expect(fiche.variants).toEqual([
      expect.objectContaining({ size: 'taille_unique', color: '', stock: 3, reserved: 0 }),
    ]);
    expect(fiche.missingToPublish).toEqual(['category']);
    const mouvements = await base.prisma.stockMovement.findMany({
      where: { variantId: fiche.variants[0]!.id },
    });
    expect(mouvements).toEqual([
      expect.objectContaining({ type: 'intake', quantityDelta: 3, authorId: v.u.id }),
    ]);
  });

  it('D5 — la même clé et le même corps rendent le même article', async () => {
    const v = await vendeuse();
    const p = await photo(v.entetes);
    const k = cle();
    const [a, b] = [await creer(v.entetes, corps([p]), k), await creer(v.entetes, corps([p]), k)];
    expect(b.json().id).toBe(a.json().id);
    expect(await base.prisma.article.count({ where: { shopId: v.boutique.id } })).toBe(1);
  });

  it('D3 — la photo d’une autre boutique, ou déjà rattachée : 409', async () => {
    const [v, w] = [await vendeuse(), await vendeuse()];
    const p = await photo(w.entetes);
    const r = await creer(v.entetes, corps([p]));
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('PHOTO_INDISPONIBLE');
    const q = await photo(v.entetes);
    expect((await creer(v.entetes, corps([q]))).statusCode).toBe(201);
    expect((await creer(v.entetes, corps([q]))).json().code).toBe('PHOTO_INDISPONIBLE');
  });

  it('un corps JSON illisible : 400, pas 500 (refus de Fastify, enveloppe ordinaire)', async () => {
    const v = await vendeuse();
    const r = await app.inject({
      method: 'POST',
      url: contrat.PATHS.articles,
      headers: { ...v.entetes, ...cle(), 'content-type': 'application/json' },
      payload: '{',
    });
    expect(r.statusCode).toBe(400);
    expect(r.json().code).toBe('REQUETE_INVALIDE');
  });

  it('R-Y1 — un univers fermé : 409', async () => {
    const v = await vendeuse();
    const p = await photo(v.entetes);
    const r = await creer(v.entetes, corps([p], { universeKey: 'tech' }));
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('UNIVERS_FERME');
  });

  it('RA-3 — un prix hors bornes : 400, avec le champ fautif', async () => {
    const v = await vendeuse();
    const p = await photo(v.entetes);
    const r = await creer(v.entetes, corps([p], { priceAriary: 99 }));
    expect(r.statusCode).toBe(400);
    expect(r.json().champs).toHaveProperty('priceAriary');
  });

  it('RA-4 — l’express : une photo, un prix, une quantité, un nom provisoire daté', async () => {
    const v = await vendeuse();
    const p = await photo(v.entetes);
    const r = await app.inject({
      method: 'POST',
      url: contrat.PATHS.express,
      headers: { ...v.entetes, ...cle(), 'accept-language': 'fr' },
      payload: { universeKey: 'mode', photoId: p, priceAriary: 8000, quantity: 1 },
    });
    expect(r.statusCode).toBe(201);
    const fiche = contrat.ArticleOwnSchema.parse(r.json());
    expect(fiche.name).toMatch(/^Article du /);
    expect(fiche.variants[0]!.stock).toBe(1);
  });

  it('le nom provisoire est à l’heure de Madagascar', () => {
    expect(nomProvisoire(new Date('2026-10-05T11:32:00Z'), 'fr')).toBe('Article du 5 oct. 14:32');
  });
});

describe('F1.1 — lire, lister, modifier', () => {
  it('« Mes articles » : du plus récent au plus ancien, la vignette liste, paginé', async () => {
    const v = await vendeuse();
    const ids: string[] = [];
    for (let i = 0; i < 22; i += 1) {
      ids.push(
        (await creer(v.entetes, corps([await photo(v.entetes)], { name: `A${i}` }))).json().id,
      );
    }
    const p1 = await app.inject({ method: 'GET', url: contrat.PATHS.articles, headers: v.entetes });
    const page1 = contrat.ArticleListSchema.parse(p1.json());
    expect(page1.elements).toHaveLength(20);
    expect(page1.elements[0]!.id).toBe(ids[21]);
    expect(page1.elements[0]!.photo).toMatch(/\/480\.webp$/);
    const p2 = await app.inject({
      method: 'GET',
      url: `${contrat.PATHS.articles}?curseur=${encodeURIComponent(page1.curseurSuivant!)}`,
      headers: v.entetes,
    });
    expect(contrat.ArticleListSchema.parse(p2.json()).elements.map((e) => e.id)).toEqual([
      ids[1],
      ids[0],
    ]);
  });

  it('l’article d’une autre boutique n’existe pas (404), un identifiant mal formé non plus', async () => {
    const [v, w] = [await vendeuse(), await vendeuse()];
    const id = (await creer(w.entetes, corps([await photo(w.entetes)]))).json().id;
    for (const ref of [id, 'pas-un-uuid']) {
      const r = await app.inject({
        method: 'GET',
        url: contrat.articlePath(ref),
        headers: v.entetes,
      });
      expect(r.statusCode, ref).toBe(404);
    }
  });

  it('modifier : réordonner et retirer des photos, effacer un facultatif', async () => {
    const v = await vendeuse();
    const [p1, p2, p3] = [await photo(v.entetes), await photo(v.entetes), await photo(v.entetes)];
    const id = (await creer(v.entetes, corps([p1, p2, p3], { brand: 'X' }))).json().id;
    const r = await app.inject({
      method: 'PATCH',
      url: contrat.articlePath(id),
      headers: v.entetes,
      payload: { photoIds: [p3, p1], brand: null, priceAriary: 50_000 },
    });
    expect(r.statusCode).toBe(200);
    const fiche = contrat.ArticleOwnSchema.parse(r.json());
    expect(fiche.photos.map((p) => p.id)).toEqual([p3, p1]);
    expect([fiche.brand, fiche.priceAriary]).toEqual([null, 50_000]);
    // La photo retirée est détachée, pas effacée : la boutique peut la reprendre.
    const libre = await base.prisma.articlePhoto.findUniqueOrThrow({ where: { id: p2 } });
    expect([libre.articleId, libre.position]).toEqual([null, null]);
  });

  it('une modification vide : 400', async () => {
    const v = await vendeuse();
    const id = (await creer(v.entetes, corps([await photo(v.entetes)]))).json().id;
    const r = await app.inject({
      method: 'PATCH',
      url: contrat.articlePath(id),
      headers: v.entetes,
      payload: {},
    });
    expect(r.statusCode).toBe(400);
  });
});
