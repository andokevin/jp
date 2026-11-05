/**
 * V2-5 — le fil « Abonnements » (F7.17, R-Q5) : regroupement des
 * nouveautés, promotions, directs devant, rien des boutiques non suivies,
 * suggestions à part quand le fil est vide.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { article as contratArticle, feed as contrat, follow, live } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { enregistrerRoutesFidelite } from '../src/modules/fidelite/routes.js';
import { enregistrerRoutesDirect } from '../src/modules/direct/routes.js';
import { enregistrerRoutesContenu } from '../src/modules/contenu/routes.js';
import { jourMalgache } from '../src/modules/contenu/fil.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;
const stockage = stockageMemoire();
let jpeg: Buffer;
const ROBES = '01920000-0000-7000-8000-000000000102';
const cle = () => ({ 'idempotency-key': crypto.randomUUID() });

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => {
      const limiteur = new Limiteur();
      enregistrerRoutesCatalogue(f, db, limiteur, stockage);
      enregistrerRoutesFidelite(f, db, limiteur);
      enregistrerRoutesDirect(f, db, limiteur, stockage);
      enregistrerRoutesContenu(f, db, stockage);
    },
  });
  await app.ready();
  jpeg = await sharp({
    create: { width: 200, height: 200, channels: 3, background: { r: 10, g: 90, b: 200 } },
  })
    .jpeg()
    .toBuffer();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

async function compte() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('fil'), language: 'fr' } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { u, entetes: enTeteBearer(s.jetonAcces) };
}

async function vendeuse() {
  const c = await compte();
  const r = await app.inject({
    method: 'POST',
    url: contratArticle.PATHS.boutique,
    headers: { ...c.entetes, ...cle() },
    payload: { name: `Boutique ${crypto.randomUUID().slice(0, 6)}` },
  });
  return { ...c, boutique: contratArticle.ShopOwnSchema.parse(r.json()) };
}

async function enLigne(v: Awaited<ReturnType<typeof vendeuse>>, nom: string) {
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
      name: nom,
      priceAriary: 30_000,
      photoIds: [p.json().id],
      quantity: 2,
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
  return id;
}

const lireFil = (entetes: Record<string, string>) =>
  app.inject({ method: 'GET', url: contrat.PATHS.fil, headers: entetes });

describe('V2-5 — le fil « Abonnements »', () => {
  it('le jour malgache d’une date (UTC+3)', () => {
    expect(jourMalgache(new Date('2026-11-07T20:59:00Z'))).toBe('2026-11-07');
    expect(jourMalgache(new Date('2026-11-07T21:00:00Z'))).toBe('2026-11-08');
  });

  it('sans abonnement : rien dans le fil, des suggestions à part ; sans compte : 401', async () => {
    const autre = await vendeuse();
    await enLigne(autre, 'Sac raphia');
    const a = await compte();
    const r = contrat.FeedSchema.parse((await lireFil(a.entetes)).json());
    expect(r.following).toBe(0);
    expect(r.elements).toEqual([]);
    expect(r.suggestions.length).toBeGreaterThan(0);
    expect((await app.inject({ method: 'GET', url: contrat.PATHS.fil })).statusCode).toBe(401);
  });

  it('les directs en cours d’abord ; une carte pour les nouveautés du jour ; la promotion ; rien des autres', async () => {
    const v = await vendeuse();
    const autre = await vendeuse();
    const ids = [
      await enLigne(v, 'Robe 1'),
      await enLigne(v, 'Robe 2'),
      await enLigne(v, 'Robe 3'),
    ];
    await enLigne(autre, 'Pas suivie');
    await app.inject({
      method: 'PUT',
      url: contratArticle.PATHS.promotion(ids[0]!),
      headers: v.entetes,
      payload: { priceAriary: 24_000, endsAt: new Date(Date.now() + 2 * 86_400_000).toISOString() },
    });
    const d = await app.inject({
      method: 'POST',
      url: live.PATHS.directs,
      headers: { ...v.entetes, ...cle() },
      payload: { title: 'Soirée wax' },
    });
    // Elle encaisse et passe en direct.
    await app.inject({ method: 'POST', url: live.PATHS.demarrer(d.json().id), headers: v.entetes });

    const a = await compte();
    await app.inject({
      method: 'PUT',
      url: follow.PATHS.abonnement(v.boutique.id),
      headers: a.entetes,
    });
    const f = contrat.FeedSchema.parse((await lireFil(a.entetes)).json());
    expect(f.following).toBe(1);
    expect(f.suggestions).toEqual([]);
    expect(f.elements.map((e) => e.type)).toEqual([
      'direct',
      expect.any(String),
      expect.any(String),
    ]);
    const nouveautes = f.elements.filter((e) => e.type === 'nouveautes');
    expect(nouveautes).toHaveLength(1);
    expect(nouveautes[0]).toMatchObject({ count: 3, boutique: { id: v.boutique.id } });
    const promo = f.elements.find((e) => e.type === 'promo');
    expect(promo).toMatchObject({ article: { id: ids[0], promo: { percent: 20 } } });
    expect(JSON.stringify(f.elements)).not.toContain('Pas suivie');
    expect((await lireFil(a.entetes)).headers['cache-control']).toBe('private, no-store');

    // Ne plus suivre : le fil se vide, les suggestions reviennent.
    await app.inject({
      method: 'DELETE',
      url: follow.PATHS.abonnement(v.boutique.id),
      headers: a.entetes,
    });
    const vide = contrat.FeedSchema.parse((await lireFil(a.entetes)).json());
    expect(vide.elements).toEqual([]);
    expect(vide.suggestions.length).toBeGreaterThan(0);
  });
});
