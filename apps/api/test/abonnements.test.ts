/**
 * V2-3 — suivre une boutique (F7.1), les listes (F7.15), la notification des
 * abonnées (F7.23). Contre un vrai PostgreSQL : le compteur sous concurrence,
 * la clé composite, l'`INSERT … SELECT` des notifications.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { article as contratArticle, follow as contrat } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { enregistrerRoutesFidelite } from '../src/modules/fidelite/routes.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;
const stockage = stockageMemoire();
let jpeg: Buffer;
const ROBES = '01920000-0000-7000-8000-000000000102';

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => {
      const limiteur = new Limiteur();
      enregistrerRoutesCatalogue(f, db, limiteur, stockage);
      enregistrerRoutesFidelite(f, db, limiteur);
    },
  });
  await app.ready();
  jpeg = await sharp({
    create: { width: 400, height: 400, channels: 3, background: { r: 90, g: 30, b: 160 } },
  })
    .jpeg()
    .toBuffer();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const cle = () => ({ 'idempotency-key': crypto.randomUUID() });

async function compte(prenom: string | null = 'Hanta', langue: 'mg' | 'fr' | 'en' = 'fr') {
  const u = await base.prisma.user.create({
    data: { email: unEmailNeuf('abo'), firstName: prenom, language: langue },
  });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { u, entetes: enTeteBearer(s.jetonAcces) };
}

async function vendeuse() {
  const c = await compte('Tiana');
  const r = await app.inject({
    method: 'POST',
    url: contratArticle.PATHS.boutique,
    headers: { ...c.entetes, ...cle() },
    payload: { name: `Boutique ${crypto.randomUUID().slice(0, 6)}` },
  });
  expect(r.statusCode).toBe(201);
  return { ...c, boutique: contratArticle.ShopOwnSchema.parse(r.json()) };
}

const suivre = (entetes: Record<string, string>, ref: string, methode: 'PUT' | 'DELETE' = 'PUT') =>
  app.inject({ method: methode, url: contrat.PATHS.abonnement(ref), headers: entetes });

async function articleEnLigne(v: Awaited<ReturnType<typeof vendeuse>>) {
  const p = await app.inject({
    method: 'POST',
    url: contratArticle.PATHS.photos,
    headers: { ...v.entetes, ...cle(), 'content-type': 'image/jpeg' },
    payload: jpeg,
  });
  const a = await app.inject({
    method: 'POST',
    url: contratArticle.PATHS.articles,
    headers: { ...v.entetes, ...cle() },
    payload: {
      universeKey: 'mode',
      name: 'Robe wax',
      priceAriary: 40_000,
      photoIds: [p.json().id],
      quantity: 2,
      categoryId: ROBES,
    },
  });
  expect(a.statusCode).toBe(201);
  const id = a.json().id as string;
  const r = await app.inject({
    method: 'PATCH',
    url: contratArticle.PATHS.statut(id),
    headers: v.entetes,
    payload: { status: 'online' },
  });
  expect(r.statusCode).toBe(200);
  return id;
}

const notifs = (userId: string, type: string) =>
  base.prisma.notification.findMany({ where: { recipientId: userId, type } });

describe('V2-3 — suivre une boutique (F7.1)', () => {
  it('un appui, idempotent ; le compteur ne bouge qu’une fois', async () => {
    const v = await vendeuse();
    const a = await compte();
    for (let i = 0; i < 2; i += 1) {
      const r = await suivre(a.entetes, v.boutique.id);
      expect(r.statusCode).toBe(200);
      expect(contrat.FollowStateSchema.parse(r.json())).toEqual({
        following: true,
        promoNotifications: true,
        followersCount: 1,
      });
    }
    // Par le slug aussi : la même boutique.
    const parSlug = await app.inject({
      method: 'GET',
      url: contrat.PATHS.abonnement(v.boutique.slug),
      headers: a.entetes,
    });
    expect(parSlug.json()).toMatchObject({ following: true, followersCount: 1 });

    for (let i = 0; i < 2; i += 1) {
      const r = await suivre(a.entetes, v.boutique.id, 'DELETE');
      expect(r.json()).toMatchObject({ following: false, followersCount: 0 });
    }
    expect((await suivre(a.entetes, v.boutique.id)).json().followersCount).toBe(1);
  });

  it('le compteur reste exact sous vingt appuis simultanés', async () => {
    const v = await vendeuse();
    const abonnees = await Promise.all(Array.from({ length: 20 }, () => compte()));
    await Promise.all(
      abonnees.flatMap((a) => [suivre(a.entetes, v.boutique.id), suivre(a.entetes, v.boutique.id)]),
    );
    const shop = await base.prisma.shop.findUniqueOrThrow({ where: { id: v.boutique.id } });
    const lignes = await base.prisma.follow.count({ where: { followedId: v.u.id } });
    expect(shop.followersCount).toBe(20);
    expect(lignes).toBe(20);
  });

  it('sa propre boutique : 409 ; une boutique inconnue : 404', async () => {
    const v = await vendeuse();
    const soi = await suivre(v.entetes, v.boutique.id);
    expect(soi.statusCode).toBe(409);
    expect(soi.json().code).toBe('ABONNEMENT_SOI');
    const a = await compte();
    expect((await suivre(a.entetes, crypto.randomUUID())).statusCode).toBe(404);
    expect((await suivre(a.entetes, 'pas-une-boutique')).statusCode).toBe(404);
  });

  it('R-Q6 — couper les promotions d’une boutique sans se désabonner ; non suivie : 404', async () => {
    const v = await vendeuse();
    const a = await compte();
    const pas = await app.inject({
      method: 'PATCH',
      url: contrat.PATHS.abonnement(v.boutique.id),
      headers: a.entetes,
      payload: { promoNotifications: false },
    });
    expect(pas.statusCode).toBe(404);
    await suivre(a.entetes, v.boutique.id);
    const r = await app.inject({
      method: 'PATCH',
      url: contrat.PATHS.abonnement(v.boutique.id),
      headers: a.entetes,
      payload: { promoNotifications: false },
    });
    expect(r.json()).toEqual({ following: true, promoNotifications: false, followersCount: 1 });
  });
});

describe('V2-3 — les listes (F7.15)', () => {
  it('« Mes abonnements » : la boutique, ses nouveautés de la semaine', async () => {
    const v = await vendeuse();
    const a = await compte();
    await suivre(a.entetes, v.boutique.id);
    await articleEnLigne(v);
    const r = await app.inject({
      method: 'GET',
      url: contrat.PATHS.abonnements,
      headers: a.entetes,
    });
    const page = contrat.FollowedShopPageSchema.parse(r.json());
    expect(page.elements).toHaveLength(1);
    expect(page.elements[0]).toMatchObject({
      boutique: { id: v.boutique.id },
      followersCount: 1,
      promoNotifications: true,
      newArticles: 1,
    });
  });

  it('R-Q3 — les abonnées vues par la boutique : un prénom, une date, rien d’autre', async () => {
    const v = await vendeuse();
    const [a, b] = [await compte('Hanta'), await compte(null)];
    await suivre(a.entetes, v.boutique.id);
    await suivre(b.entetes, v.boutique.id);
    const r = await app.inject({ method: 'GET', url: contrat.PATHS.abonnes, headers: v.entetes });
    expect(r.statusCode).toBe(200);
    const liste = contrat.FollowersSchema.parse(r.json());
    expect(liste).toMatchObject({ count: 2, new30d: 2 });
    for (const e of r.json().elements as Record<string, unknown>[]) {
      expect(Object.keys(e).sort()).toEqual(['firstName', 'since']);
    }
    expect(liste.elements.map((e) => e.firstName)).toEqual([null, 'Hanta']);
    // Sans boutique : 403.
    const sans = await app.inject({
      method: 'GET',
      url: contrat.PATHS.abonnes,
      headers: a.entetes,
    });
    expect(sans.statusCode).toBe(403);
  });
});

describe('V2-3 — prévenir les abonnées (F7.23)', () => {
  it('une nouveauté, dans la langue de chacune, une fois par 24 h ; la promotion respecte R-Q6', async () => {
    const v = await vendeuse();
    const fr = await compte('Hanta', 'fr');
    const mg = await compte('Rado', 'mg');
    await suivre(fr.entetes, v.boutique.id);
    await suivre(mg.entetes, v.boutique.id);

    const id = await articleEnLigne(v);
    const [nfr] = await notifs(fr.u.id, 'abonnement.nouveaute');
    const [nmg] = await notifs(mg.u.id, 'abonnement.nouveaute');
    expect(nfr?.title).toBe(`Nouveauté chez ${v.boutique.name}`);
    expect(nmg?.title).toContain('Vaovao');
    expect(nfr?.data).toMatchObject({ articleId: id, shopSlug: v.boutique.slug });

    // Une seconde nouveauté le même jour : pas de seconde notification.
    await articleEnLigne(v);
    expect(await notifs(fr.u.id, 'abonnement.nouveaute')).toHaveLength(1);

    // Rado coupe les promotions de cette boutique.
    await app.inject({
      method: 'PATCH',
      url: contrat.PATHS.abonnement(v.boutique.id),
      headers: mg.entetes,
      payload: { promoNotifications: false },
    });
    const r = await app.inject({
      method: 'PUT',
      url: contratArticle.PATHS.promotion(id),
      headers: v.entetes,
      payload: {
        priceAriary: 30_000,
        endsAt: new Date(Date.now() + 3 * 24 * 3_600_000).toISOString(),
      },
    });
    expect(r.statusCode).toBe(200);
    const [promo] = await notifs(fr.u.id, 'abonnement.promo');
    expect(promo?.body).toContain('−25 %');
    expect(await notifs(mg.u.id, 'abonnement.promo')).toHaveLength(0);
  });
});
