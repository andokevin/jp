/** F1.19 — vitrine « catalogue d'abord ». Spec : docs/specs/F1.19-vitrine-catalogue-dabord.md */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { dashboard, storefront } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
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

const lire = (url: string) => app.inject({ method: 'GET', url });
const heure = (h: number) => new Date(Date.now() + h * 3_600_000);

async function uneBoutique(nom = 'Miora') {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('vc') } });
  const s = await base.prisma.shop.create({
    data: { userId: u.id, name: nom, slug: `vc-${crypto.randomUUID()}` },
  });
  return { u, s };
}

async function unArticle(shopId: string, status: 'online' | 'draft' = 'online', nom = 'Robe') {
  const a = await base.prisma.article.create({
    data: { shopId, universeKey: 'mode', name: nom, priceAriary: 50_000 },
  });
  if (status === 'online') {
    await base.proprietaire.query(
      `UPDATE article SET status = 'online', published_at = now() WHERE id = $1`,
      [a.id],
    );
  }
  const v = await base.prisma.variant.create({ data: { articleId: a.id, stockQuantity: 3 } });
  return { a, v };
}

const direct = (
  shopId: string,
  status: 'scheduled' | 'ongoing',
  debut: Date,
  title = 'Collection',
) =>
  base.prisma.liveStream.create({
    // V2-4a — un direct en cours est daté (`live_stream_demarre_date`).
    data: {
      shopId,
      title,
      status,
      scheduledStartAt: debut,
      ...(status === 'ongoing' ? { startedAt: debut } : {}),
    },
  });

describe('F1.19 — le direct en bandeau, le prochain rendez-vous (RC-1, RC-2)', () => {
  it('en cours : live.now, et la grille reste entière', async () => {
    const { s } = await uneBoutique();
    await unArticle(s.id);
    await unArticle(s.id);
    const d = await direct(s.id, 'ongoing', heure(-1), 'Nouvelle collection');
    const v = storefront.StorefrontSchema.parse(
      (await lire(storefront.PATHS.storefront(s.slug))).json(),
    );
    expect(v.header.live.now).toEqual({ id: d.id, title: 'Nouvelle collection' });
    expect(v.articles.elements).toHaveLength(2);
  });

  it('revue — un direct « en cours » depuis 20 h, jamais clôturé : pas de bandeau', async () => {
    const { s } = await uneBoutique();
    await base.prisma.liveStream.create({
      data: {
        shopId: s.id,
        title: 'Oublié',
        status: 'ongoing',
        scheduledStartAt: heure(-20),
        startedAt: heure(-20),
      },
    });
    expect((await lire(storefront.PATHS.storefront(s.slug))).json().header.live.now).toBeNull();
  });

  it('prévu demain : live.next ; prévu il y a 5 h et jamais lancé : rien', async () => {
    const { s } = await uneBoutique();
    await direct(s.id, 'scheduled', heure(-5));
    const demain = await direct(s.id, 'scheduled', heure(24));
    const h = (await lire(storefront.PATHS.storefront(s.slug))).json().header;
    expect(h.live.now).toBeNull();
    expect(h.live.next).toMatchObject({ id: demain.id });
  });

  it('RC-3 — une vitrine vide porte quand même son en-tête et le prochain direct', async () => {
    const { s } = await uneBoutique();
    await direct(s.id, 'scheduled', heure(48));
    const v = (await lire(storefront.PATHS.storefront(s.slug))).json();
    expect(v.articles.elements).toEqual([]);
    expect(v.header.live.next).not.toBeNull();
  });
});

describe('F1.19 — le chiffre par origine (RC-4)', () => {
  async function commande(
    acheteuseId: string,
    lignes: { variantId: string; shopId: string; prix: number; q: number; remise?: number }[],
    status: string,
    origin: 'direct' | 'catalogue' | 'clip',
    ilYaJours = 1,
  ) {
    const cree = new Date(Date.now() - ilYaJours * 86_400_000);
    const o = await base.prisma.salesOrder.create({
      data: {
        numero: `JP-${crypto.randomUUID()}`,
        buyerId: acheteuseId,
        universeKey: 'mode',
        status: status as never,
        origin,
        subtotal: 1,
        total: 1,
        createdAt: cree,
      },
    });
    for (const l of lignes) {
      await base.prisma.orderLine.create({
        data: {
          orderId: o.id,
          variantId: l.variantId,
          shopId: l.shopId,
          quantity: l.q,
          unitPrice: l.prix,
          lineDiscount: l.remise ?? 0,
          createdAt: cree,
        },
      });
    }
  }

  it('payées ou au-delà, remise déduite, autre boutique et période exclues', async () => {
    const { u: vendeuse, s } = await uneBoutique();
    const { s: autre } = await uneBoutique('Autre');
    const { v } = await unArticle(s.id);
    const { v: va } = await unArticle(autre.id);
    const ach = await base.prisma.user.create({ data: { email: unEmailNeuf('ach') } });
    const L = (prix: number, q: number, remise = 0) => ({
      variantId: v.id,
      shopId: s.id,
      prix,
      q,
      remise,
    });
    await commande(ach.id, [L(30_000, 1)], 'paid', 'direct');
    await commande(ach.id, [L(20_000, 2, 5_000), L(10_000, 1)], 'confirmed', 'catalogue');
    await commande(ach.id, [L(99_000, 1)], 'awaiting_payment', 'catalogue'); // pas vendue
    await commande(ach.id, [L(99_000, 1)], 'cancelled', 'clip'); // annulée
    await commande(ach.id, [L(99_000, 1)], 'paid', 'catalogue', 40); // hors période
    await commande(
      ach.id,
      [{ variantId: va.id, shopId: autre.id, prix: 99_000, q: 1 }],
      'paid',
      'direct',
    );
    const sess = await ouvrirUneSession(base.prisma, vendeuse.id);
    const r = await app.inject({
      method: 'GET',
      url: dashboard.PATHS.tableauDeBord,
      headers: enTeteBearer(sess.jetonAcces),
    });
    const t = dashboard.TableauDeBordSchema.parse(r.json());
    expect(t.origines.find((o) => o.origin === 'direct')).toEqual({
      origin: 'direct',
      orders: 1,
      revenueAriary: 30_000,
    });
    expect(t.origines.find((o) => o.origin === 'catalogue')).toEqual({
      origin: 'catalogue',
      orders: 1,
      revenueAriary: 45_000,
    });
    expect(t.origines.find((o) => o.origin === 'clip')?.orders).toBe(0);
    expect(t.total).toEqual({ orders: 2, revenueAriary: 75_000 });
    expect(t.partHorsDirectPourMille).toBe(600);
  });

  it('sans vente : part null ; sans boutique : BOUTIQUE_ABSENTE', async () => {
    const { u } = await uneBoutique();
    const sess = await ouvrirUneSession(base.prisma, u.id);
    const t = (
      await app.inject({
        method: 'GET',
        url: dashboard.PATHS.tableauDeBord,
        headers: enTeteBearer(sess.jetonAcces),
      })
    ).json();
    expect(t.partHorsDirectPourMille).toBeNull();
    const sans = await base.prisma.user.create({ data: { email: unEmailNeuf('sans') } });
    const s2 = await ouvrirUneSession(base.prisma, sans.id);
    const r = await app.inject({
      method: 'GET',
      url: dashboard.PATHS.tableauDeBord,
      headers: enTeteBearer(s2.jetonAcces),
    });
    expect(r.json().code).toBe('BOUTIQUE_ABSENTE');
  });
});

describe('F1.19 — l’aperçu de lien (RC-5)', () => {
  it('revue — une boutique inconnue : 404, jamais en cache public', async () => {
    const r = await lire('/b/personne-ici');
    expect(r.statusCode).toBe(404);
    expect(String(r.headers['cache-control'] ?? '')).not.toContain('public');
  });

  it('vitrine : HTML, Open Graph, texte échappé, cache 5 min', async () => {
    const { s } = await uneBoutique('<script>x</script>');
    const r = await lire(`/b/${s.slug}`);
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toMatch(/^text\/html/);
    expect(r.headers['cache-control']).toBe('public, max-age=300');
    expect(r.body).toContain('og:title');
    expect(r.body).not.toContain('<script>x');
    expect(r.body).toContain('Boutique sur JP');
    expect(r.body).toContain('og:locale');
    expect(r.headers['content-security-policy']).toContain("default-src 'none'");
  });

  it('fiche : en ligne oui ; brouillon et boutique supprimée : 404', async () => {
    const { s } = await uneBoutique();
    const { a } = await unArticle(s.id, 'online', 'Robe wax');
    const r = await lire(`/a/${a.id}`);
    expect(r.body).toContain('Robe wax — 50');
    const { a: b } = await unArticle(s.id, 'draft');
    expect((await lire(`/a/${b.id}`)).statusCode).toBe(404);
    const { s: morte } = await uneBoutique();
    await base.prisma.shop.update({ where: { id: morte.id }, data: { deletedAt: new Date() } });
    expect((await lire(`/b/${morte.slug}`)).statusCode).toBe(404);
  });
});
