/**
 * V2-11 — le rang client (F7.18), les paliers (F7.6), « Mes clientes »
 * (F7.5), mon palier (F7.19). R-R1 (par boutique), R-R2 (confirmées
 * seulement), R-R3 (score), R-R6 (démarrage), R-R10 (avertir avant), R-R11
 * (journal idempotent).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { loyalty } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { enregistrerRoutesFidelite } from '../src/modules/fidelite/routes.js';
import { service as fidelite } from '../src/modules/fidelite/index.js';
import { changerStatut } from '../src/modules/commande/machine.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => {
      const limiteur = new Limiteur();
      enregistrerRoutesCatalogue(f, db, limiteur, stockageMemoire('https://m.test'));
      enregistrerRoutesFidelite(f, db, limiteur);
    },
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const JOUR = 86_400_000;
type Entetes = Record<string, string>;
let numero = 900_000;

async function personne(prenom = 'Hanta') {
  const u = await base.prisma.user.create({
    data: { email: unEmailNeuf('rang'), firstName: prenom, language: 'fr' },
  });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { id: u.id, entetes: enTeteBearer(s.jetonAcces) };
}

async function boutique() {
  const v = await personne('Miora');
  const shop = await base.prisma.shop.create({
    data: {
      userId: v.id,
      name: 'Miora',
      slug: `rang-${crypto.randomUUID()}`,
      verificationStatus: 'verified',
      mobileMoneyMsisdn: '0340000001',
    },
  });
  const a = await base.prisma.article.create({
    data: {
      shopId: shop.id,
      universeKey: 'mode',
      name: 'Robe wax',
      priceAriary: 10_000,
      status: 'online',
      publishedAt: new Date(),
    },
  });
  const variant = await base.prisma.variant.create({
    data: { articleId: a.id, taille: 'M', stockQuantity: 100 },
  });
  return { v, shop, variant, article: a };
}

type Boutique = Awaited<ReturnType<typeof boutique>>;

/** Une commande livrée de `montant` Ar d'articles (sans frais). */
async function commande(b: Boutique, clienteId: string, montant: number, status = 'delivered') {
  numero += 1;
  return base.prisma.salesOrder.create({
    data: {
      numero: String(numero),
      buyerId: clienteId,
      status: status as 'delivered',
      origin: 'catalogue',
      universeKey: 'mode',
      deliveryMode: 'home',
      subtotal: montant,
      shippingFee: 0,
      total: montant,
      lignes: {
        create: [
          {
            variantId: b.variant.id,
            shopId: b.shop.id,
            quantity: 1,
            unitPrice: montant,
            commissionPerMille: 80,
            paymentTermsMode: 'commission',
          },
        ],
      },
    },
  });
}

/** Confirmée à la date `le` (le service, comme la machine l'appelle). */
async function confirmee(b: Boutique, clienteId: string, montant: number, le = new Date()) {
  const o = await commande(b, clienteId, montant, 'confirmed');
  await base.prisma.$transaction((tx) => fidelite.rang.surConfirmee(tx, o.id, le));
  return o;
}

const rangDe = (b: Boutique, userId: string) =>
  base.prisma.customerRank.findUniqueOrThrow({
    where: { shopId_userId: { shopId: b.shop.id, userId } },
    include: { tier: true },
  });

const clientes = async (e: Entetes, q = '') => {
  const r = await app.inject({ method: 'GET', url: `${loyalty.PATHS.clientes}${q}`, headers: e });
  expect(r.statusCode).toBe(200);
  return loyalty.CustomerListSchema.parse(r.json());
};

const monPalier = async (e: Entetes, ref: string) => {
  const r = await app.inject({ method: 'GET', url: loyalty.PATHS.monPalier(ref), headers: e });
  expect(r.statusCode).toBe(200);
  return loyalty.MyTierSchema.parse(r.json());
};

/** Une boutique qui a déjà cinq clientes : elle classe (R-R6). */
async function boutiqueQuiClasse() {
  const b = await boutique();
  const autres = [];
  for (let i = 0; i < loyalty.CLIENTES_MIN; i += 1) {
    const c = await personne(`Cliente${i}`);
    await confirmee(b, c.id, 10_000);
    autres.push(c);
  }
  return { b, autres };
}

describe('R-R3 — le score et les paliers, en une phrase', () => {
  it('1 point par 1 000 Ar, 10 par commande, −20 par annulation après paiement ; jamais négatif', () => {
    expect(loyalty.scoreDe({ montant: 120_000, commandes: 2, annulations: 0 })).toBe(140);
    expect(loyalty.scoreDe({ montant: 120_000, commandes: 2, annulations: 1 })).toBe(120);
    expect(loyalty.scoreDe({ montant: 0, commandes: 0, annulations: 3 })).toBe(0);
  });

  it('un palier par l’un OU l’autre seuil ; un seuil à 0 ne compte pas ; l’ordre est vérifié', () => {
    const [bronze, argent] = loyalty.PALIERS_DEFAUT;
    expect(loyalty.atteint(bronze!, 0, 1)).toBe(true);
    expect(loyalty.atteint(argent!, 100_000, 1)).toBe(true);
    expect(loyalty.atteint(argent!, 99_999, 2)).toBe(false);
    expect(loyalty.problemePaliers(loyalty.PALIERS_DEFAUT)).toBeNull();
    expect(
      loyalty.problemePaliers([
        { amountThreshold: 0, ordersThreshold: 3 },
        { amountThreshold: 0, ordersThreshold: 2 },
      ]),
    ).toBe('ordre');
    expect(loyalty.problemePaliers([{ amountThreshold: 0, ordersThreshold: 0 }])).toBe(
      'seuil_vide',
    );
  });
});

describe('R-R11, R-R2 — le journal et le rang à la confirmation', () => {
  it('par la machine : journal une fois, rang calculé, quatre paliers par défaut en français', async () => {
    const b = await boutique();
    const c = await personne();
    const o = await commande(b, c.id, 60_000);
    await base.prisma.$transaction((tx) => changerStatut(tx, o.id, 'delivered', 'confirmed'));
    // Un rejeu (planificateur relancé) n'ajoute rien au journal.
    await base.prisma.$transaction((tx) => fidelite.rang.surConfirmee(tx, o.id, new Date()));
    expect(await base.prisma.confirmedSaleLog.count({ where: { orderId: o.id } })).toBe(1);
    await confirmee(b, c.id, 60_000);
    const r = await rangDe(b, c.id);
    expect([r.totalAmount, r.orderCount, r.score, r.tier?.name]).toEqual([
      120_000,
      2,
      140,
      'Argent',
    ]);
    const noms = await base.prisma.loyaltyTier.findMany({
      where: { shopId: b.shop.id },
      orderBy: { rankOrder: 'asc' },
      select: { name: true },
    });
    expect(noms.map((n) => n.name)).toEqual(['Bronze', 'Argent', 'Or', 'VIP']);
  });

  it('une commande payée mais pas confirmée ne compte pas ; une annulation après paiement coûte 20 points', async () => {
    const b = await boutique();
    const c = await personne();
    await commande(b, c.id, 500_000, 'paid');
    await confirmee(b, c.id, 30_000);
    expect((await rangDe(b, c.id)).score).toBe(40);
    const annulee = await commande(b, c.id, 20_000, 'refunded');
    await base.prisma.salesOrder.update({
      where: { id: annulee.id },
      data: { cancelledBy: 'buyer', cancelledAt: new Date() },
    });
    await confirmee(b, c.id, 10_000);
    const r = await rangDe(b, c.id);
    expect([r.totalAmount, r.orderCount, r.cancellationsCount, r.score]).toEqual([
      40_000, 2, 1, 40,
    ]);
  });

  it('R-R1 — par boutique : ce qu’elle achète ailleurs ne compte pas ici', async () => {
    const a = await boutique();
    const b = await boutique();
    const c = await personne();
    await confirmee(a, c.id, 900_000);
    await confirmee(b, c.id, 10_000);
    expect((await rangDe(b, c.id)).totalAmount).toBe(10_000);
    expect((await rangDe(a, c.id)).tier?.name).toBe('VIP');
  });
});

describe('F7.5 — « Mes clientes »', () => {
  it('R-R6 — moins de cinq clientes : démarrage, aucun palier montré, les plus récentes d’abord', async () => {
    const b = await boutique();
    const c1 = await personne('Ando');
    const c2 = await personne('Bako');
    await confirmee(b, c1.id, 900_000, new Date(Date.now() - 10 * JOUR));
    await confirmee(b, c2.id, 10_000);
    const l = await clientes(b.v.entetes);
    expect([l.starting, l.count]).toEqual([true, 2]);
    expect(l.elements.map((x) => x.firstName)).toEqual(['Bako', 'Ando']);
    expect(l.elements.every((x) => x.tier === null)).toBe(true);
    expect((await monPalier(c1.entetes, b.shop.slug)).visible).toBe(false);
    // Aucune « montée » annoncée tant que la boutique ne classe pas.
    expect(await base.prisma.notification.count({ where: { recipientId: c1.id } })).toBe(0);
  });

  it('cinq clientes et plus : par rang, paliers montrés ; filtres palier et inactives', async () => {
    const { b } = await boutiqueQuiClasse();
    const fidele = await personne('Fidèle');
    await confirmee(b, fidele.id, 400_000, new Date(Date.now() - 40 * JOUR));
    const l = await clientes(b.v.entetes);
    expect(l.starting).toBe(false);
    expect(l.elements[0]).toMatchObject({ firstName: 'Fidèle', amountAriary: 400_000, score: 410 });
    expect(l.elements[0]?.tier?.name).toBe('Or');
    const or = l.elements[0]!.tier!.id;
    expect((await clientes(b.v.entetes, `?palier=${or}`)).elements.map((x) => x.firstName)).toEqual(
      ['Fidèle'],
    );
    expect(
      (await clientes(b.v.entetes, '?inactivesJours=30')).elements.map((x) => x.firstName),
    ).toEqual(['Fidèle']);
    // « Meilleures du mois » : la fidèle a acheté il y a 40 jours, elle n'est pas en tête.
    expect((await clientes(b.v.entetes, '?tri=mois')).elements[0]?.firstName).not.toBe('Fidèle');
  });

  it('la fiche : commandes, tailles, articles préférés, note privée ; rien pour une autre boutique', async () => {
    const { b } = await boutiqueQuiClasse();
    const c = await personne('Voahangy');
    await confirmee(b, c.id, 20_000);
    await confirmee(b, c.id, 20_000);
    const r = await app.inject({
      method: 'GET',
      url: loyalty.PATHS.cliente(c.id),
      headers: b.v.entetes,
    });
    const f = loyalty.CustomerDetailSchema.parse(r.json());
    expect(f.orders).toHaveLength(2);
    expect(f.sizes).toEqual(['M']);
    expect(f.favoriteArticles).toEqual([{ id: b.article.id, name: 'Robe wax', quantity: 2 }]);
    expect(f.note).toBeNull();

    const note = (text: string | null, e = b.v.entetes, id = c.id) =>
      app.inject({ method: 'PUT', url: loyalty.PATHS.note(id), headers: e, payload: { text } });
    expect((await note('Taille M, préfère le wax.')).json()).toEqual({
      note: 'Taille M, préfère le wax.',
    });
    const relue = loyalty.CustomerDetailSchema.parse(
      (
        await app.inject({ method: 'GET', url: loyalty.PATHS.cliente(c.id), headers: b.v.entetes })
      ).json(),
    );
    expect(relue.note).toBe('Taille M, préfère le wax.');
    expect((await note('')).json()).toEqual({ note: null });

    // R-R1 — une autre boutique ne voit ni la fiche ni la note.
    const autre = await boutique();
    expect(
      (
        await app.inject({
          method: 'GET',
          url: loyalty.PATHS.cliente(c.id),
          headers: autre.v.entetes,
        })
      ).statusCode,
    ).toBe(404);
    expect((await note('x', autre.v.entetes)).statusCode).toBe(404);
  });
});

describe('F7.6 — les paliers de la boutique', () => {
  it('modifier recalcule ; un ordre incohérent est refusé ; désactiver cache les paliers', async () => {
    const { b } = await boutiqueQuiClasse();
    const c = await personne();
    await confirmee(b, c.id, 50_000);
    await confirmee(b, c.id, 50_000);
    expect((await rangDe(b, c.id)).tier?.name).toBe('Argent');

    const fixer = (corps: object) =>
      app.inject({
        method: 'PUT',
        url: loyalty.PATHS.paliers,
        headers: b.v.entetes,
        payload: corps,
      });
    const mauvais = await fixer({
      enabled: true,
      tiers: [
        { name: 'A', amountThreshold: 0, ordersThreshold: 3 },
        { name: 'B', amountThreshold: 0, ordersThreshold: 2 },
      ],
    });
    expect(mauvais.json().champs).toMatchObject({ tiers: 'ordre' });

    const r = await fixer({
      enabled: true,
      tiers: [
        { name: 'Amie', amountThreshold: 0, ordersThreshold: 1 },
        { name: 'Habituée', amountThreshold: 500_000, ordersThreshold: 5 },
      ],
    });
    const p = loyalty.TiersSchema.parse(r.json());
    expect(p.tiers.map((t) => t.name)).toEqual(['Amie', 'Habituée']);
    expect((await rangDe(b, c.id)).tier?.name).toBe('Amie');

    await fixer({
      enabled: false,
      tiers: p.tiers.map(({ name, amountThreshold, ordersThreshold }) => ({
        name,
        amountThreshold,
        ordersThreshold,
      })),
    });
    expect((await rangDe(b, c.id)).tierId).toBeNull();
    expect((await clientes(b.v.entetes)).elements.every((x) => x.tier === null)).toBe(true);
    expect((await monPalier(c.entetes, b.shop.slug)).visible).toBe(false);
  });
});

describe('F7.19 — mon palier, et ce qui manque', () => {
  it('« Encore 1 commande ou 40 000 Ar » ; une montée est annoncée', async () => {
    const { b } = await boutiqueQuiClasse();
    const c = await personne();
    await confirmee(b, c.id, 30_000);
    await confirmee(b, c.id, 30_000);
    const m = await monPalier(c.entetes, b.shop.slug);
    expect(m).toMatchObject({
      visible: true,
      tier: { name: 'Bronze', rankOrder: 1 },
      next: { name: 'Argent', orders: 1, amountAriary: 40_000 },
      amountAriary: 60_000,
      orders: 2,
    });
    const notes = await base.prisma.notification.findMany({
      where: { recipientId: c.id, type: 'fidelite.palier' },
    });
    expect(notes.map((n) => n.title)).toEqual(['Cliente Bronze chez Miora !']);
    await confirmee(b, c.id, 30_000);
    expect((await monPalier(c.entetes, b.shop.slug)).tier?.name).toBe('Argent');
  });

  it('une boutique inconnue : 404', async () => {
    const c = await personne();
    const r = await app.inject({
      method: 'GET',
      url: loyalty.PATHS.monPalier('inconnue'),
      headers: c.entetes,
    });
    expect(r.statusCode).toBe(404);
  });
});

describe('R-R10, R-R11 — la nuit', () => {
  it('avertie 30 jours avant, une seule fois ; le palier tombe quand la fenêtre a glissé', async () => {
    const { b } = await boutiqueQuiClasse();
    const c = await personne();
    const t0 = Date.now() - 300 * JOUR;
    await confirmee(b, c.id, 10_000, new Date(t0));
    await confirmee(b, c.id, 10_000, new Date(t0 + JOUR));
    await confirmee(b, c.id, 10_000, new Date(t0 + 2 * JOUR));
    const r = await rangDe(b, c.id);
    expect(r.tier?.name).toBe('Argent');
    // Le plus vieil achat sort de la fenêtre dans un an : Argent tombe à cette date.
    const echeance = r.tierKeptUntil!.getTime();
    const attendu = new Date(t0);
    attendu.setUTCMonth(attendu.getUTCMonth() + 12);
    expect(echeance).toBe(attendu.getTime());

    const avant = new Date(echeance - 20 * JOUR);
    await fidelite.rang.balayer(base.prisma, avant);
    await fidelite.rang.balayer(base.prisma, avant);
    const alertes = await base.prisma.notification.findMany({
      where: { recipientId: c.id, type: 'fidelite.palier_echeance' },
    });
    expect(alertes).toHaveLength(1);
    expect(alertes[0]?.title).toBe('Votre palier Argent chez Miora se termine');

    await fidelite.rang.balayer(base.prisma, new Date(echeance + 3_600_000));
    const apres = await rangDe(b, c.id);
    expect([apres.orderCount, apres.tier?.name]).toEqual([2, 'Bronze']);
  });

  it('le rattrapage : une commande confirmée sans trace est journalisée, une seule fois', async () => {
    const b = await boutique();
    const c = await personne();
    await commande(b, c.id, 70_000, 'confirmed');
    await fidelite.rang.balayer(base.prisma);
    await fidelite.rang.balayer(base.prisma);
    expect(await base.prisma.confirmedSaleLog.count({ where: { userId: c.id } })).toBe(1);
    expect((await rangDe(b, c.id)).totalAmount).toBe(70_000);
  });

  it('un compte supprimé ne reste pas dans la liste', async () => {
    const b = await boutique();
    const c = await personne();
    await confirmee(b, c.id, 10_000);
    await base.prisma.user.update({ where: { id: c.id }, data: { deletedAt: new Date() } });
    await confirmee(b, c.id, 10_000);
    expect(await base.prisma.customerRank.count({ where: { userId: c.id } })).toBe(0);
  });
});
