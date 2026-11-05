/** F1.11 — la vitrine publique. Spec : docs/specs/F1.11-vitrine.md */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { article as contratArticle, encodeCursor, storefront as contrat } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { nomAuteur } from '../src/modules/catalogue/vitrine.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutesCatalogue(f, db, new Limiteur(), stockageMemoire()),
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const cle = () => ({ 'idempotency-key': crypto.randomUUID() });
const lire = (url: string) => app.inject({ method: 'GET', url });

async function uneBoutique(extra: Record<string, unknown> = {}) {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('vit') } });
  const s = await base.prisma.shop.create({
    data: { userId: u.id, name: 'Miora', slug: `miora-${crypto.randomUUID()}`, ...extra },
  });
  return { u, s };
}

async function unArticle(
  shopId: string,
  o: {
    status?: 'online' | 'hidden' | 'draft';
    stock?: number;
    reserve?: number;
    publie?: string;
    deleted?: boolean;
  } = {},
) {
  const status = o.status ?? 'online';
  // Créé brouillon puis publié en un UPDATE à la date voulue (microsecondes
  // comprises) : `published_at` ne se réécrit plus une fois posée (F1.7).
  const a = await base.prisma.article.create({
    data: {
      shopId,
      universeKey: 'mode',
      name: 'Robe wax',
      priceAriary: 50_000,
      ...(o.deleted ? { deletedAt: new Date() } : {}),
    },
  });
  if (status !== 'draft') {
    await base.proprietaire.query(
      `UPDATE article SET status = $2::article_status,
              published_at = COALESCE($3::timestamptz, now()) WHERE id = $1`,
      [a.id, status, o.publie ?? null],
    );
  }
  await base.prisma.variant.create({
    data: { articleId: a.id, stockQuantity: o.stock ?? 2, reservedQuantity: o.reserve ?? 0 },
  });
  await base.prisma.articlePhoto.create({
    data: { shopId, articleId: a.id, position: 0, storageKey: `photos/${shopId}/${a.id}` },
  });
  return a;
}

describe('F1.11 — l’en-tête (RV-1, RV-2, RV-3, RV-7)', () => {
  it('sans compte, par slug et par identifiant : la même vitrine, en cache 30 s', async () => {
    const { s } = await uneBoutique({
      description: 'Robes de Tana',
      averageShippingDelay: 30,
      shippingDelaySample: 3,
    });
    await unArticle(s.id);
    const parSlug = await lire(contrat.PATHS.storefront(s.slug));
    const parId = await lire(contrat.PATHS.storefront(s.id));
    expect(parSlug.statusCode).toBe(200);
    expect(parSlug.headers['cache-control']).toBe('public, max-age=30');
    expect(parId.json()).toEqual(parSlug.json());
    const v = contrat.StorefrontSchema.parse(parSlug.json());
    expect(v.header).toMatchObject({
      boutique: { id: s.id, slug: s.slug, verifiee: false },
      description: 'Robes de Tana',
      salesOpen: true,
      trustScore: null,
      salesCount: 0,
      rating: { average: null, count: 0 },
      averageShippingDelayH: 30,
      shippingDelay: { hours: 30, days: 2, source: 'measured', sample: 3 },
    });
    expect(v.articles.elements).toHaveLength(1);
  });

  it('boutique supprimée, inconnue : 404, jamais en cache public (revue)', async () => {
    const { s } = await uneBoutique({ deletedAt: new Date() });
    const r = await lire(contrat.PATHS.storefront(s.slug));
    expect(r.statusCode).toBe(404);
    expect(String(r.headers['cache-control'] ?? '')).not.toContain('public');
    for (const url of [contrat.PATHS.reviews('personne'), contrat.PATHS.lives('personne')]) {
      expect((await lire(url)).statusCode).toBe(404);
    }
    expect((await lire(contrat.PATHS.storefront(crypto.randomUUID()))).statusCode).toBe(404);
    expect((await lire(contrat.PATHS.storefront('personne'))).statusCode).toBe(404);
  });

  it('boutique gelée : visible, rien d’achetable', async () => {
    const { s } = await uneBoutique({ salesFrozen: true });
    const a = await unArticle(s.id);
    expect((await lire(contrat.PATHS.storefront(s.slug))).json().header.salesOpen).toBe(false);
    expect((await lire(contrat.PATHS.article(a.id))).json()).toMatchObject({
      buyable: false,
      listed: true,
    });
  });

  it('RV-7 — ventes honorées : score et nombre ; avis : moyenne et nombre', async () => {
    const { s } = await uneBoutique();
    await base.prisma.trustScore.create({
      data: { shopId: s.id, score: 4.25, honoredSalesCount: 3 },
    });
    for (const note of [5, 4, 4]) {
      const acheteuse = await base.prisma.user.create({
        data: { email: unEmailNeuf('avis'), firstName: 'Hanta', lastName: 'rakoto' },
      });
      const o = await base.prisma.salesOrder.create({
        data: {
          numero: `JP-${crypto.randomUUID()}`,
          buyerId: acheteuse.id,
          universeKey: 'mode',
          status: 'confirmed',
          subtotal: 1000,
          total: 1000,
        },
      });
      await base.prisma.review.create({
        data: { orderId: o.id, authorId: acheteuse.id, shopId: s.id, note, text: 'Belle robe' },
      });
    }
    const h = (await lire(contrat.PATHS.storefront(s.slug))).json().header;
    expect(h).toMatchObject({
      trustScore: 4.25,
      salesCount: 3,
      rating: { average: 4.3, count: 3 },
    });
    const page = contrat.StorefrontReviewPageSchema.parse(
      (await lire(`${contrat.PATHS.reviews(s.slug)}?taille=2`)).json(),
    );
    expect(page.elements).toHaveLength(2);
    expect(page.elements[0]).toMatchObject({ authorName: 'Hanta R.', note: 4 });
    const suite = (
      await lire(`${contrat.PATHS.reviews(s.slug)}?taille=2&curseur=${page.curseurSuivant}`)
    ).json();
    expect(suite.elements).toHaveLength(1);
    expect(suite.curseurSuivant).toBeNull();
  });

  it('D5 — l’auteur : prénom et initiale, rien sans prénom', () => {
    expect(nomAuteur('Hanta', 'rakoto')).toBe('Hanta R.');
    expect(nomAuteur(' Hanta ', null)).toBe('Hanta');
    expect(nomAuteur(null, 'Rakoto')).toBeNull();
    expect(nomAuteur('  ', 'Rakoto')).toBeNull();
  });
});

describe('F1.11 — la grille (RV-4, D2)', () => {
  it('en ligne seulement, les plus récemment publiés d’abord', async () => {
    const { s } = await uneBoutique();
    const ancien = await unArticle(s.id, { publie: '2026-01-01T10:00:00Z' });
    const recent = await unArticle(s.id, { publie: '2026-03-01T10:00:00Z' });
    await unArticle(s.id, { status: 'hidden' });
    await unArticle(s.id, { status: 'draft' });
    await unArticle(s.id, { deleted: true });
    const epuise = await unArticle(s.id, { publie: '2026-02-01T10:00:00Z', stock: 1, reserve: 1 });
    const els = (await lire(contrat.PATHS.articles(s.slug))).json().elements;
    expect(els.map((e: { id: string }) => e.id)).toEqual([recent.id, epuise.id, ancien.id]);
    expect(els[1].soldOut).toBe(true);
    // RV-8 — la vignette n'a pas de taille « detail ».
    expect(Object.keys(els[0].cover).sort()).toEqual(['list', 'thumb']);
  });

  it('pagination : ni doublon ni trou, même à la microseconde près', async () => {
    const { s } = await uneBoutique();
    const ids: string[] = [];
    for (let n = 1; n <= 5; n += 1) {
      // Cinq dates dans la même milliseconde : un curseur en millisecondes
      // (JSON) sauterait ou répéterait.
      ids.push((await unArticle(s.id, { publie: `2026-05-01T10:00:00.00000${n}Z` })).id);
    }
    // Deux à la même microseconde : départagés par l'identifiant.
    const a = await unArticle(s.id, { publie: '2026-05-01T09:00:00Z' });
    const b = await unArticle(s.id, { publie: '2026-05-01T09:00:00Z' });
    const vus: string[] = [];
    let curseur: string | null = null;
    do {
      const q: string = `?taille=2${curseur ? `&curseur=${curseur}` : ''}`;
      const p = contrat.StorefrontTilePageSchema.parse(
        (await lire(`${contrat.PATHS.articles(s.id)}${q}`)).json(),
      );
      vus.push(...p.elements.map((e) => e.id));
      curseur = p.curseurSuivant;
    } while (curseur);
    expect(vus).toEqual([...ids.reverse(), ...[a.id, b.id].sort().reverse()]);
  });

  it('un curseur forgé rend la première page, jamais une erreur', async () => {
    const { s } = await uneBoutique();
    await unArticle(s.id);
    for (const c of [
      'nimportequoi',
      encodeCursor({ p: '2026-13-45T99:00:00.000000Z', i: crypto.randomUUID() }),
      encodeCursor({ p: "'; DROP TABLE article; --", i: 'x' }),
      // Revue — V8 accepte le 31 février, Postgres non ; l'an 0000 non plus.
      encodeCursor({ p: '2026-02-31T00:00:00.000000Z', i: crypto.randomUUID() }),
      encodeCursor({ p: '0000-01-01T00:00:00.000000Z', i: crypto.randomUUID() }),
    ]) {
      const r = await lire(`${contrat.PATHS.articles(s.slug)}?curseur=${encodeURIComponent(c)}`);
      expect([r.statusCode, r.json().elements.length]).toEqual([200, 1]);
    }
  });
});

describe('F1.11 — la fiche publique (RV-5, RV-6)', () => {
  it('en ligne : 200 ; masquée : 200 hors liste ; brouillon, supprimée : 404', async () => {
    const { s } = await uneBoutique();
    const enLigne = await unArticle(s.id);
    const masque = await unArticle(s.id, { status: 'hidden' });
    const brouillon = await unArticle(s.id, { status: 'draft' });
    const supprime = await unArticle(s.id, { deleted: true });
    const f = contrat.ArticlePublicSchema.parse(
      (await lire(contrat.PATHS.article(enLigne.id))).json(),
    );
    expect(f).toMatchObject({ listed: true, buyable: true, boutique: { slug: s.slug } });
    expect(f.photos[0]?.urls.detail).toBeDefined();
    expect((await lire(contrat.PATHS.article(masque.id))).json()).toMatchObject({
      listed: false,
      buyable: false,
    });
    expect((await lire(contrat.PATHS.article(brouillon.id))).statusCode).toBe(404);
    expect((await lire(contrat.PATHS.article(supprime.id))).statusCode).toBe(404);
    expect((await lire(contrat.PATHS.article('pas-un-uuid'))).statusCode).toBe(404);
  });

  it('R-A3 — une variante tout réservée est présente, disponible 0, épuisée', async () => {
    const { s } = await uneBoutique();
    const a = await unArticle(s.id, { stock: 2, reserve: 0 });
    await base.prisma.variant.create({
      data: { articleId: a.id, taille: 'M', stockQuantity: 1, reservedQuantity: 1 },
    });
    const f = (await lire(contrat.PATHS.article(a.id))).json();
    expect(f.variants).toHaveLength(2);
    expect(f.variants.find((v: { size: string }) => v.size === 'M')).toMatchObject({
      available: 0,
      soldOut: true,
    });
    expect(f.soldOut).toBe(false);
  });

  it('RV-1 — rien de privé ne sort', async () => {
    const { s } = await uneBoutique({
      mobileMoneyMsisdn: '+261340000000',
      verificationStatus: 'pending',
    });
    const a = await unArticle(s.id, { reserve: 1 });
    for (const url of [
      contrat.PATHS.storefront(s.slug),
      contrat.PATHS.article(a.id),
      contrat.PATHS.articles(s.slug),
    ]) {
      const texte = (await lire(url)).body;
      for (const interdit of [
        'reserved',
        'verificationStatus',
        'pending',
        '261340000000',
        'userId',
      ]) {
        expect(texte).not.toContain(interdit);
      }
    }
  });
});

describe('F1.11 — les directs', () => {
  it('en cours puis prévus ; passés avec replay seulement ; prévu oublié : absent', async () => {
    const { s } = await uneBoutique();
    const heure = (h: number) => new Date(Date.now() + h * 3_600_000);
    const mk = (status: 'scheduled' | 'ongoing' | 'ended', debut: Date, recordingUrl?: string) =>
      base.prisma.liveStream.create({
        data: {
          shopId: s.id,
          title: status,
          status,
          scheduledStartAt: debut,
          // V2-4a — démarré : daté ; terminé : une fin (CHECK).
          ...(status !== 'scheduled' ? { startedAt: debut } : {}),
          ...(status === 'ended' ? { endedAt: debut } : {}),
          recordingUrl: recordingUrl ?? null,
        },
      });
    const demain = await mk('scheduled', heure(24));
    const enCours = await mk('ongoing', heure(-1));
    await mk('scheduled', heure(-5));
    const replay = await mk('ended', heure(-48), 'https://m.jp.mg/r.m3u8');
    await mk('ended', heure(-72));
    const d = contrat.StorefrontLivesSchema.parse((await lire(contrat.PATHS.lives(s.slug))).json());
    expect(d.upcoming.map((x) => x.id)).toEqual([enCours.id, demain.id]);
    expect(d.past.elements.map((x) => x.id)).toEqual([replay.id]);
    expect(d.past.elements[0]?.hasReplay).toBe(true);
  });

  it('les replays se paginent ; « à venir » revient sur chaque page', async () => {
    const { s } = await uneBoutique();
    const debut = new Date(Date.now() - 86_400_000);
    for (let n = 0; n < 3; n += 1) {
      await base.prisma.liveStream.create({
        data: {
          shopId: s.id,
          title: `r${n}`,
          status: 'ended',
          scheduledStartAt: debut,
          startedAt: debut,
          endedAt: debut,
          recordingUrl: 'https://m.jp.mg/r.m3u8',
        },
      });
    }
    const p1 = (await lire(`${contrat.PATHS.lives(s.slug)}?taille=2`)).json();
    expect(p1.past.elements).toHaveLength(2);
    const p2 = (
      await lire(`${contrat.PATHS.lives(s.slug)}?taille=2&curseur=${p1.past.curseurSuivant}`)
    ).json();
    expect(p2.past.elements).toHaveLength(1);
    expect(p2.past.curseurSuivant).toBeNull();
  });
});

describe('F1.11 — l’accès public (revue)', () => {
  it('un jeton invalide n’empêche pas de lire une vitrine publique', async () => {
    const { s } = await uneBoutique();
    const r = await app.inject({
      method: 'GET',
      url: contrat.PATHS.storefront(s.slug),
      headers: { authorization: 'Bearer invalide' },
    });
    expect(r.statusCode).toBe(200);
  });

  it('au-delà du plafond de lecture par réseau : 429', async () => {
    const autre = await creerServeur({
      db: base.prisma,
      journaux: false,
      modules: (f, db) => enregistrerRoutesCatalogue(f, db, new Limiteur(), stockageMemoire()),
    });
    await autre.ready();
    try {
      let dernier = 0;
      for (let n = 0; n <= 300; n += 1) {
        dernier = (await autre.inject({ method: 'GET', url: contrat.PATHS.storefront('rien') }))
          .statusCode;
      }
      expect(dernier).toBe(429);
    } finally {
      await autre.close();
    }
  }, 60_000);
});

describe('F1.11 — la propriétaire (D3)', () => {
  async function vendeuse() {
    const u = await base.prisma.user.create({ data: { email: unEmailNeuf('vitv') } });
    const s = await ouvrirUneSession(base.prisma, u.id);
    return { u, entetes: enTeteBearer(s.jetonAcces) };
  }
  const patch = (entetes: Record<string, string>, description: unknown) =>
    app.inject({
      method: 'PATCH',
      url: contrat.PATHS.description,
      headers: { ...entetes, ...cle() },
      payload: { description },
    });

  it('pose, efface ; 501 caractères refusés ; sans boutique : BOUTIQUE_ABSENTE', async () => {
    const v = await vendeuse();
    expect((await patch(v.entetes, 'x')).json().code).toBe('BOUTIQUE_ABSENTE');
    await app.inject({
      method: 'POST',
      url: contratArticle.PATHS.boutique,
      headers: { ...v.entetes, ...cle() },
      payload: { name: 'Ma boutique' },
    });
    const r = await patch(v.entetes, '  Robes de Tana  ');
    expect([r.statusCode, r.json().description]).toEqual([200, 'Robes de Tana']);
    expect((await patch(v.entetes, 'a'.repeat(501))).statusCode).toBe(400);
    expect((await patch(v.entetes, '')).json().description).toBeNull();
    expect((await patch(v.entetes, null)).json().description).toBeNull();
  });

  it('RV-3 — une boutique nommée comme un uuid reçoit un slug qui n’en est pas un', async () => {
    const v = await vendeuse();
    const r = await app.inject({
      method: 'POST',
      url: contratArticle.PATHS.boutique,
      headers: { ...v.entetes, ...cle() },
      payload: { name: crypto.randomUUID() },
    });
    expect(r.statusCode).toBe(201);
    expect(r.json().slug).toMatch(/^b-/);
    expect((await lire(contrat.PATHS.storefront(r.json().slug))).statusCode).toBe(200);
  });
});
