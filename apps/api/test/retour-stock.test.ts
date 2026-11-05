/**
 * V2-7 — « Prévenez-moi quand ça revient » (F7.4) : demandes dans l'ordre
 * d'arrivée, notifications en proportion du stock revenu, fenêtre de 30 min,
 * une seule notification par alerte, réarmement en fin de liste.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { article as contratArticle, restock as contrat } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { retours } from '../src/modules/catalogue/retours.js';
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
    modules: (f, db) => enregistrerRoutesCatalogue(f, db, new Limiteur(), stockage),
  });
  await app.ready();
  jpeg = await sharp({
    create: { width: 200, height: 200, channels: 3, background: { r: 9, g: 9, b: 9 } },
  })
    .jpeg()
    .toBuffer();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

async function compte(prenom = 'Hanta') {
  const u = await base.prisma.user.create({
    data: { email: unEmailNeuf('rs'), firstName: prenom, language: 'fr' },
  });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { u, entetes: enTeteBearer(s.jetonAcces) };
}

/** Une boutique, une robe : S épuisée, M disponible. */
async function robe() {
  const v = await compte('Tiana');
  await app.inject({
    method: 'POST',
    url: contratArticle.PATHS.boutique,
    headers: { ...v.entetes, ...cle() },
    payload: { name: `Boutique ${crypto.randomUUID().slice(0, 6)}` },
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
      name: 'Robe lin',
      priceAriary: 40_000,
      photoIds: [p.json().id],
      categoryId: ROBES,
      variants: [
        { size: 'S', quantity: 0 },
        { size: 'M', quantity: 2 },
      ],
    },
  });
  const fiche = contratArticle.ArticleOwnSchema.parse(a.json());
  await app.inject({
    method: 'PATCH',
    url: contratArticle.PATHS.statut(fiche.id),
    headers: v.entetes,
    payload: { status: 'online' },
  });
  const S = fiche.variants.find((x) => x.size === 'S')!.id;
  const M = fiche.variants.find((x) => x.size === 'M')!.id;
  const reassort = (quantiteS: number) =>
    app.inject({
      method: 'PUT',
      url: contratArticle.grillePath(fiche.id),
      headers: v.entetes,
      payload: {
        variants: [
          { size: 'S', quantity: quantiteS },
          { size: 'M', quantity: 2 },
        ],
      },
    });
  return { v, articleId: fiche.id, S, M, reassort };
}

const demander = (entetes: Record<string, string>, variantId: string) =>
  app.inject({ method: 'PUT', url: contrat.PATHS.alerte(variantId), headers: entetes });

describe('V2-7 — « Prévenez-moi quand ça revient » (F7.4)', () => {
  it('seulement sur une taille épuisée ; le rang suit l’ordre d’arrivée ; un double appui ne change rien', async () => {
    const r = await robe();
    const [a, b] = [await compte('Hanta'), await compte('Mialy')];
    const dispo = await demander(a.entetes, r.M);
    expect(dispo.statusCode).toBe(409);
    expect(dispo.json().code).toBe('ALERTE_INUTILE');

    expect(contrat.RestockAlertStateSchema.parse((await demander(a.entetes, r.S)).json())).toEqual({
      active: true,
      position: 1,
      notified: false,
    });
    expect((await demander(b.entetes, r.S)).json()).toMatchObject({ position: 2 });
    expect((await demander(a.entetes, r.S)).json()).toMatchObject({ position: 1 });

    // Annuler : B monte d'un rang ; A redemande et repart en fin de liste.
    const annule = await app.inject({
      method: 'DELETE',
      url: contrat.PATHS.alerte(r.S),
      headers: a.entetes,
    });
    expect(annule.json()).toEqual({ active: false, position: null, notified: false });
    const etatB = await app.inject({
      method: 'GET',
      url: contrat.PATHS.alerte(r.S),
      headers: b.entetes,
    });
    expect(etatB.json()).toMatchObject({ position: 1 });
    expect((await demander(a.entetes, r.S)).json()).toMatchObject({ position: 2 });
    expect((await app.inject({ method: 'PUT', url: contrat.PATHS.alerte(r.S) })).statusCode).toBe(
      401,
    );
  });

  it('en proportion du retour, dans l’ordre ; la fenêtre de 30 min ; une seule fois par alerte', async () => {
    const r = await robe();
    const comptes = [await compte('Un'), await compte('Deux'), await compte('Trois')];
    for (const c of comptes) await demander(c.entetes, r.S);
    // Rien à prévenir tant que la taille est épuisée.
    expect(await retours.prevenir(base.prisma)).toBe(0);

    await r.reassort(2);
    const t0 = new Date();
    expect(await retours.prevenir(base.prisma, t0)).toBe(2);
    const prevenues = await base.prisma.notification.findMany({
      where: { type: 'stock.retour', recipientId: { in: comptes.map((c) => c.u.id) } },
      orderBy: { createdAt: 'asc' },
    });
    expect(prevenues.map((n) => n.recipientId)).toEqual([comptes[0]!.u.id, comptes[1]!.u.id]);
    expect(prevenues[0]?.title).toBe('De retour : Robe lin');
    expect(prevenues[0]?.data).toMatchObject({ articleId: r.articleId, variantId: r.S });

    // Dans la fenêtre : personne de plus, même si les pièces restent.
    expect(await retours.prevenir(base.prisma, new Date(t0.getTime() + 60_000))).toBe(0);
    // Après la fenêtre, les pièces sont toujours là : la suivante est prévenue.
    expect(await retours.prevenir(base.prisma, new Date(t0.getTime() + 31 * 60_000))).toBe(1);
    // Plus personne en attente : rien de plus, jamais deux fois.
    expect(await retours.prevenir(base.prisma, new Date(t0.getTime() + 90 * 60_000))).toBe(0);
    expect(
      await base.prisma.notification.count({
        where: { type: 'stock.retour', recipientId: { in: comptes.map((c) => c.u.id) } },
      }),
    ).toBe(3);

    const liste = contrat.RestockAlertListSchema.parse(
      (
        await app.inject({
          method: 'GET',
          url: contrat.PATHS.mesAlertes,
          headers: comptes[0]!.entetes,
        })
      ).json(),
    );
    expect(liste.elements[0]).toMatchObject({
      size: 'S',
      available: 2,
      article: { name: 'Robe lin' },
    });
    expect(liste.elements[0]?.notifiedAt).not.toBeNull();
  });

  it('deux balayages simultanés ne préviennent pas deux fois', async () => {
    const r = await robe();
    const comptes = [await compte('A'), await compte('B'), await compte('C')];
    for (const c of comptes) await demander(c.entetes, r.S);
    await r.reassort(1);
    const [x, y] = await Promise.all([
      retours.prevenir(base.prisma),
      retours.prevenir(base.prisma),
    ]);
    expect(x + y).toBe(1);
  });

  it('un article masqué ne prévient personne', async () => {
    const r = await robe();
    const a = await compte('Hanta');
    await demander(a.entetes, r.S);
    await app.inject({
      method: 'PATCH',
      url: contratArticle.PATHS.statut(r.articleId),
      headers: r.v.entetes,
      payload: { status: 'hidden' },
    });
    await r.reassort(1);
    expect(await retours.prevenir(base.prisma)).toBe(0);
  });
});
