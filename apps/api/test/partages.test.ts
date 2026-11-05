/**
 * V2-8 — le partage (F7.11) : lien court avec aperçu, ouvertures comptées
 * (pas celles des robots), pages d'état utiles quand la cible a disparu.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { article as contratArticle, share } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { estRobot } from '../src/modules/catalogue/partages.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;
const stockage = stockageMemoire('https://medias.jp.test');
let jpeg: Buffer;
const ROBES = '01920000-0000-7000-8000-000000000102';
const BASE = 'https://lien.jp.test';
const cle = () => ({ 'idempotency-key': crypto.randomUUID() });
const HUMAIN = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
const WHATSAPP = 'WhatsApp/2.23.20.0 A';

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutesCatalogue(f, db, new Limiteur(), stockage, BASE),
  });
  await app.ready();
  jpeg = await sharp({
    create: { width: 200, height: 200, channels: 3, background: { r: 200, g: 50, b: 50 } },
  })
    .jpeg()
    .toBuffer();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

async function compte() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('pa'), language: 'fr' } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { u, entetes: enTeteBearer(s.jetonAcces) };
}

async function articleEnLigne() {
  const v = await compte();
  const b = await app.inject({
    method: 'POST',
    url: contratArticle.PATHS.boutique,
    headers: { ...v.entetes, ...cle() },
    payload: { name: `Miora ${crypto.randomUUID().slice(0, 5)}` },
  });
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
      name: 'Robe wax bleue',
      priceAriary: 50_000,
      photoIds: [p.json().id],
      quantity: 1,
      categoryId: ROBES,
    },
  });
  const id = a.json().id as string;
  await app.inject({
    method: 'PATCH',
    url: contratArticle.PATHS.statut(id),
    headers: v.entetes,
    payload: { status: 'online' },
  });
  return { v, boutique: b.json() as { id: string; name: string; slug: string }, id };
}

const partager = (corps: Record<string, unknown>, entetes: Record<string, string> = {}) =>
  app.inject({ method: 'POST', url: share.PATHS.partages, headers: entetes, payload: corps });

describe('V2-8 — le partage (F7.11)', () => {
  it('un lien court avec l’aperçu ; le même partage reprend son lien', async () => {
    const { id } = await articleEnLigne();
    const r = await partager({ targetType: 'article', targetId: id, channel: 'whatsapp' });
    expect(r.statusCode).toBe(201);
    const l = share.ShareLinkSchema.parse(r.json());
    expect(l.url).toBe(`${BASE}/p/${l.code}`);
    expect(l.code).toMatch(/^[a-z2-9]{8}$/);
    expect(l.preview.title).toMatch(/^Robe wax bleue — 50.000 Ar$/);
    expect(l.preview.image).toContain('https://medias.jp.test/');
    expect(share.messagePartage(l)).toBe(`${l.preview.title}\n${l.url}`);

    const encore = share.ShareLinkSchema.parse(
      (await partager({ targetType: 'article', targetId: id, channel: 'whatsapp' })).json(),
    );
    expect(encore.code).toBe(l.code);
    const autreCanal = share.ShareLinkSchema.parse(
      (await partager({ targetType: 'article', targetId: id, channel: 'facebook' })).json(),
    );
    expect(autreCanal.code).not.toBe(l.code);

    // Connectée : le lien est le sien.
    const a = await compte();
    const sien = share.ShareLinkSchema.parse(
      (
        await partager({ targetType: 'article', targetId: id, channel: 'whatsapp' }, a.entetes)
      ).json(),
    );
    const ligne = await base.prisma.shareLink.findUniqueOrThrow({ where: { code: sien.code } });
    expect(ligne.creatorId).toBe(a.u.id);
  });

  it('ouvrir : la page porte les balises Open Graph ; une personne compte, un robot non', async () => {
    const { id } = await articleEnLigne();
    const l = share.ShareLinkSchema.parse(
      (await partager({ targetType: 'article', targetId: id, channel: 'messenger' })).json(),
    );
    const robot = await app.inject({
      method: 'GET',
      url: share.PATHS.court(l.code),
      headers: { 'user-agent': WHATSAPP },
    });
    expect(robot.statusCode).toBe(200);
    expect(robot.body).toContain('og:title');
    expect(robot.body).toContain('og:image');
    expect(robot.body).toContain(`jp://article/${id}`);
    await app.inject({
      method: 'GET',
      url: share.PATHS.court(l.code),
      headers: { 'user-agent': HUMAIN },
    });
    await app.inject({
      method: 'GET',
      url: share.PATHS.court(l.code),
      headers: { 'user-agent': HUMAIN },
    });
    const ligne = await base.prisma.shareLink.findUniqueOrThrow({ where: { code: l.code } });
    expect(ligne.clicks).toBe(2);
    expect(estRobot('facebookexternalhit/1.1')).toBe(true);
    expect(estRobot(HUMAIN)).toBe(false);
  });

  it('une cible disparue : une page d’état (410) ; un code inconnu : 404 — jamais une erreur brute', async () => {
    const { id } = await articleEnLigne();
    const l = share.ShareLinkSchema.parse(
      (await partager({ targetType: 'article', targetId: id, channel: 'autre' })).json(),
    );
    await base.prisma.article.update({ where: { id }, data: { deletedAt: new Date() } });
    const parti = await app.inject({ method: 'GET', url: share.PATHS.court(l.code) });
    expect(parti.statusCode).toBe(410);
    expect(parti.headers['content-type']).toContain('text/html');
    expect(parti.body).toContain('Ce n’est plus disponible');
    const inconnu = await app.inject({ method: 'GET', url: share.PATHS.court('zzzzzzzz') });
    expect(inconnu.statusCode).toBe(404);
    expect(inconnu.body).toContain('Ce lien n’existe plus');
    // Partager une cible disparue : 404.
    expect(
      (await partager({ targetType: 'article', targetId: id, channel: 'autre' })).statusCode,
    ).toBe(404);
  });

  it('une vitrine et un direct se partagent aussi ; /d/:id rend l’aperçu du direct', async () => {
    const { v, boutique } = await articleEnLigne();
    const vb = share.ShareLinkSchema.parse(
      (
        await partager({ targetType: 'boutique', targetId: boutique.id, channel: 'facebook' })
      ).json(),
    );
    expect(vb.preview.title).toBe(boutique.name);

    const d = await base.prisma.liveStream.create({
      data: {
        shopId: boutique.id,
        title: 'Arrivage wax',
        status: 'ongoing',
        scheduledStartAt: new Date(),
        startedAt: new Date(),
      },
    });
    const ld = share.ShareLinkSchema.parse(
      (
        await partager({ targetType: 'direct', targetId: d.id, channel: 'whatsapp' }, v.entetes)
      ).json(),
    );
    expect(ld.preview.title).toBe(`${boutique.name} est en direct — Arrivage wax`);
    const page = await app.inject({ method: 'GET', url: `/d/${d.id}` });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain(`jp://direct/${d.id}`);
    expect(
      (await partager({ targetType: 'direct', targetId: 'pas-un-id', channel: 'autre' }))
        .statusCode,
    ).toBe(400);
  });
});
