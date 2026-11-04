/**
 * V2-2 — la promotion d'un article (F1.9), sa duplication (F1.8), la
 * création en lot (F1.3). Contre un vrai PostgreSQL : les `CHECK` du prix
 * barré et le balayage de fin sont éprouvés en base.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { article as contrat, storefront } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { promoDe, terminerEchues } from '../src/modules/catalogue/promotions.js';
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
  jpeg = await sharp({
    create: { width: 600, height: 600, channels: 3, background: { r: 20, g: 120, b: 60 } },
  })
    .jpeg()
    .toBuffer();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const cle = () => ({ 'idempotency-key': crypto.randomUUID() });
const JOUR = 24 * 3_600_000;
const dans = (ms: number) => new Date(Date.now() + ms).toISOString();

async function vendeuse() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('promo') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  const entetes = enTeteBearer(s.jetonAcces);
  const r = await app.inject({
    method: 'POST',
    url: contrat.PATHS.boutique,
    headers: { ...entetes, ...cle() },
    payload: { name: `Boutique ${crypto.randomUUID().slice(0, 6)}` },
  });
  expect(r.statusCode).toBe(201);
  return { entetes, boutique: contrat.ShopOwnSchema.parse(r.json()) };
}

async function photo(entetes: Record<string, string>): Promise<string> {
  const r = await app.inject({
    method: 'POST',
    url: contrat.PATHS.photos,
    headers: { ...entetes, ...cle(), 'content-type': 'image/jpeg' },
    payload: jpeg,
  });
  expect(r.statusCode).toBe(201);
  return contrat.PhotoUploadedSchema.parse(r.json()).id;
}

async function unArticle(entetes: Record<string, string>, extra: Record<string, unknown> = {}) {
  const r = await app.inject({
    method: 'POST',
    url: contrat.PATHS.articles,
    headers: { ...entetes, ...cle() },
    payload: {
      universeKey: 'mode',
      name: 'Robe wax',
      priceAriary: 45_000,
      photoIds: [await photo(entetes), await photo(entetes)],
      quantity: 3,
      ...extra,
    },
  });
  expect(r.statusCode).toBe(201);
  return contrat.ArticleOwnSchema.parse(r.json());
}

const promo = (entetes: Record<string, string>, id: string, corps: Record<string, unknown>) =>
  app.inject({
    method: 'PUT',
    url: contrat.PATHS.promotion(id),
    headers: { ...entetes, ...cle() },
    payload: corps,
  });

describe('V2-2 — la promotion (F1.9)', () => {
  it('le prix payé baisse, le prix d’avant est barré, la remise calculée au serveur', async () => {
    const v = await vendeuse();
    const a = await unArticle(v.entetes);
    const r = await promo(v.entetes, a.id, { priceAriary: 36_000, endsAt: dans(7 * JOUR) });
    expect(r.statusCode).toBe(200);
    const fiche = contrat.ArticleOwnSchema.parse(r.json());
    expect(fiche.priceAriary).toBe(36_000);
    expect(fiche.promo).toMatchObject({ originalPriceAriary: 45_000, percent: 20 });

    // La vitrine publique la montre : la vignette et la fiche.
    await base.prisma.article.update({
      where: { id: a.id },
      data: { status: 'online', publishedAt: new Date() },
    });
    const publique = await app.inject({ method: 'GET', url: `/articles/${a.id}` });
    expect(publique.statusCode).toBe(200);
    const p = storefront.ArticlePublicSchema.parse(publique.json());
    expect(p.priceAriary).toBe(36_000);
    expect(p.promo?.originalPriceAriary).toBe(45_000);
    const grille = await app.inject({
      method: 'GET',
      url: `/boutiques/${v.boutique.slug}/articles`,
    });
    const tuile = storefront.StorefrontTilePageSchema.parse(grille.json()).elements[0];
    expect(tuile?.promo?.percent).toBe(20);
  });

  it('changer la promotion garde le prix barré d’origine ; l’arrêter le rend', async () => {
    const v = await vendeuse();
    const a = await unArticle(v.entetes);
    await promo(v.entetes, a.id, { priceAriary: 40_000, endsAt: dans(3 * JOUR) });
    const r = await promo(v.entetes, a.id, { priceAriary: 30_000, endsAt: dans(JOUR) });
    expect(contrat.ArticleOwnSchema.parse(r.json()).promo?.originalPriceAriary).toBe(45_000);

    const fin = await app.inject({
      method: 'DELETE',
      url: contrat.PATHS.promotion(a.id),
      headers: { ...v.entetes, ...cle() },
    });
    expect(fin.statusCode).toBe(200);
    const apres = contrat.ArticleOwnSchema.parse(fin.json());
    expect(apres.priceAriary).toBe(45_000);
    expect(apres.promo).toBeNull();
    // Arrêter deux fois ne change rien.
    const encore = await app.inject({
      method: 'DELETE',
      url: contrat.PATHS.promotion(a.id),
      headers: { ...v.entetes, ...cle() },
    });
    expect(contrat.ArticleOwnSchema.parse(encore.json()).priceAriary).toBe(45_000);
  });

  it('refuse une remise hors bornes et une fin hors fenêtre (400, champ nommé)', async () => {
    const v = await vendeuse();
    const a = await unArticle(v.entetes);
    const cas: [Record<string, unknown>, Record<string, string>][] = [
      [{ priceAriary: 45_000, endsAt: dans(JOUR) }, { priceAriary: 'pas_moins_cher' }],
      [{ priceAriary: 44_000, endsAt: dans(JOUR) }, { priceAriary: 'remise_faible' }],
      [{ priceAriary: 1_000, endsAt: dans(JOUR) }, { priceAriary: 'remise_forte' }],
      [{ priceAriary: 30_000, endsAt: dans(10 * 60_000) }, { endsAt: 'trop_tot' }],
      [{ priceAriary: 30_000, endsAt: dans(40 * JOUR) }, { endsAt: 'trop_tard' }],
    ];
    for (const [corps, champs] of cas) {
      const r = await promo(v.entetes, a.id, corps);
      expect(r.statusCode, JSON.stringify(corps)).toBe(400);
      expect(r.json().champs).toMatchObject(champs);
    }
  });

  it('pendant une promotion, un autre prix par la fiche est refusé (409), le même passe', async () => {
    const v = await vendeuse();
    const a = await unArticle(v.entetes);
    await promo(v.entetes, a.id, { priceAriary: 36_000, endsAt: dans(JOUR) });
    const autre = await app.inject({
      method: 'PATCH',
      url: contrat.articlePath(a.id),
      headers: { ...v.entetes, ...cle() },
      payload: { priceAriary: 39_000 },
    });
    expect(autre.statusCode).toBe(409);
    expect(autre.json().code).toBe('PROMOTION_EN_COURS');
    const meme = await app.inject({
      method: 'PATCH',
      url: contrat.articlePath(a.id),
      headers: { ...v.entetes, ...cle() },
      payload: { priceAriary: 36_000, name: 'Robe wax bleue' },
    });
    expect(meme.statusCode).toBe(200);
  });

  it('R-U11 — à la fin, le balayage rend le prix d’avant ; avant lui, plus de prix barré affiché', async () => {
    const v = await vendeuse();
    const a = await unArticle(v.entetes);
    await promo(v.entetes, a.id, { priceAriary: 36_000, endsAt: dans(2 * 3_600_000) });
    const plusTard = new Date(Date.now() + 3 * 3_600_000);

    const ligne = await base.prisma.article.findUniqueOrThrow({ where: { id: a.id } });
    expect(promoDe(ligne, plusTard)).toBeNull();
    expect(promoDe(ligne)).not.toBeNull();

    expect(await terminerEchues(base.prisma, plusTard)).toBeGreaterThanOrEqual(1);
    const apres = await base.prisma.article.findUniqueOrThrow({ where: { id: a.id } });
    expect(apres.priceAriary).toBe(45_000);
    expect(apres.originalPriceAriary).toBeNull();
    expect(apres.promoEndsAt).toBeNull();
  });

  it('la base refuse un prix barré plus bas que le prix, ou sans fin', async () => {
    const v = await vendeuse();
    const a = await unArticle(v.entetes);
    await expect(
      base.prisma.article.update({
        where: { id: a.id },
        data: { originalPriceAriary: 40_000, promoEndsAt: new Date(Date.now() + JOUR) },
      }),
    ).rejects.toThrow();
    await expect(
      base.prisma.article.update({ where: { id: a.id }, data: { originalPriceAriary: 50_000 } }),
    ).rejects.toThrow();
  });
});

describe('V2-2 — la duplication (F1.8)', () => {
  it('une copie en brouillon : fiche, grille à zéro, photos référencées, prix d’avant', async () => {
    const v = await vendeuse();
    const a = await unArticle(v.entetes, {
      quantity: undefined,
      variants: [
        { size: 'S', color: 'Bleu', quantity: 2 },
        { size: 'M', color: 'Bleu', quantity: 4 },
      ],
      brand: 'Wax & Co',
      condition: 'excellent',
    });
    await base.prisma.article.update({
      where: { id: a.id },
      data: { status: 'online', publishedAt: new Date() },
    });
    await promo(v.entetes, a.id, { priceAriary: 36_000, endsAt: dans(JOUR) });

    const k = cle();
    const r = await app.inject({
      method: 'POST',
      url: contrat.PATHS.dupliquer(a.id),
      headers: { ...v.entetes, ...k },
    });
    expect(r.statusCode).toBe(201);
    const copie = contrat.ArticleOwnSchema.parse(r.json());
    expect(copie.id).not.toBe(a.id);
    expect(copie.status).toBe('draft');
    expect(copie.publishedAt).toBeNull();
    expect(copie.name).toBe('Robe wax');
    expect(copie.priceAriary).toBe(45_000);
    expect(copie.promo).toBeNull();
    expect(copie).toMatchObject({ brand: 'Wax & Co', condition: 'excellent' });
    expect(copie.variants.map((x) => [x.size, x.color, x.stock])).toEqual([
      ['S', 'Bleu', 0],
      ['M', 'Bleu', 0],
    ]);
    // Les mêmes fichiers, de nouvelles lignes.
    expect(copie.photos.map((p) => p.urls.list)).toEqual(a.photos.map((p) => p.urls.list));
    expect(copie.photos.map((p) => p.id)).not.toEqual(a.photos.map((p) => p.id));

    // Rejoué sous la même clé : la même copie.
    const encore = await app.inject({
      method: 'POST',
      url: contrat.PATHS.dupliquer(a.id),
      headers: { ...v.entetes, ...k },
    });
    expect(contrat.ArticleOwnSchema.parse(encore.json()).id).toBe(copie.id);
    // La source est intacte : toujours en ligne, toujours en promotion.
    const source = await app.inject({
      method: 'GET',
      url: contrat.articlePath(a.id),
      headers: v.entetes,
    });
    expect(contrat.ArticleOwnSchema.parse(source.json())).toMatchObject({
      status: 'online',
      priceAriary: 36_000,
    });
  });

  it('l’article d’une autre boutique n’existe pas (404)', async () => {
    const [v, autre] = [await vendeuse(), await vendeuse()];
    const a = await unArticle(v.entetes);
    const r = await app.inject({
      method: 'POST',
      url: contrat.PATHS.dupliquer(a.id),
      headers: { ...autre.entetes, ...cle() },
    });
    expect(r.statusCode).toBe(404);
  });
});

describe('V2-2 — la création en lot (F1.3)', () => {
  it('un brouillon par photo, numéroté ; rejoué sous la même clé, le même lot', async () => {
    const v = await vendeuse();
    const photoIds = [await photo(v.entetes), await photo(v.entetes), await photo(v.entetes)];
    const k = cle();
    const envoyer = (cles: Record<string, string>) =>
      app.inject({
        method: 'POST',
        url: contrat.PATHS.lot,
        headers: { ...v.entetes, ...cles },
        payload: { universeKey: 'mode', priceAriary: 15_000, photoIds },
      });
    const r = await envoyer(k);
    expect(r.statusCode).toBe(201);
    const lot = contrat.ArticleBatchResultSchema.parse(r.json());
    expect(lot.articles).toHaveLength(3);
    for (const [i, a] of lot.articles.entries()) {
      expect(a.status).toBe('draft');
      expect(a.priceAriary).toBe(15_000);
      expect(a.name.endsWith(` · ${i + 1}`)).toBe(true);
      expect(a.photos.map((p) => p.id)).toEqual([photoIds[i]]);
      expect(a.variants).toMatchObject([{ size: contrat.SIZE_ONE, stock: 1 }]);
      expect(a.missingToPublish).toEqual(['category']);
    }

    const rejoue = await envoyer(k);
    expect(contrat.ArticleBatchResultSchema.parse(rejoue.json()).articles.map((a) => a.id)).toEqual(
      lot.articles.map((a) => a.id),
    );
    // Sans la clé : les photos sont prises, aucun doublon (D3).
    const doublon = await envoyer(cle());
    expect(doublon.statusCode).toBe(409);
    expect(doublon.json().code).toBe('PHOTO_INDISPONIBLE');
    expect(await base.prisma.article.count({ where: { shopId: v.boutique.id } })).toBe(3);
  });

  it('tout ou rien : une photo d’une autre boutique annule le lot', async () => {
    const [v, autre] = [await vendeuse(), await vendeuse()];
    const r = await app.inject({
      method: 'POST',
      url: contrat.PATHS.lot,
      headers: { ...v.entetes, ...cle() },
      payload: {
        universeKey: 'mode',
        priceAriary: 15_000,
        photoIds: [await photo(v.entetes), await photo(autre.entetes)],
      },
    });
    expect(r.statusCode).toBe(409);
    expect(await base.prisma.article.count({ where: { shopId: v.boutique.id } })).toBe(0);
  });

  it('plus de trente photos : 400', async () => {
    const v = await vendeuse();
    const r = await app.inject({
      method: 'POST',
      url: contrat.PATHS.lot,
      headers: { ...v.entetes, ...cle() },
      payload: {
        universeKey: 'mode',
        priceAriary: 15_000,
        photoIds: Array.from({ length: contrat.BATCH_MAX + 1 }, () => crypto.randomUUID()),
      },
    });
    expect(r.statusCode).toBe(400);
  });
});
