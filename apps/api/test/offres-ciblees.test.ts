/**
 * V2-12 — les offres réservées à un palier (F7.24) et les codes personnels
 * (F7.9) : R-U5 (palier relu à la commande), R-U6 (code rendu à
 * l'annulation), R-U7 (une remise par ligne, la meilleure), R-U8 (nommées),
 * et qui paie quoi au grand livre.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { cart, loyalty, order, payment, promotion, shipping, storefront } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { enregistrerRoutesCommande } from '../src/modules/commande/routes.js';
import { enregistrerRoutesFidelite } from '../src/modules/fidelite/routes.js';
import { service as fidelite } from '../src/modules/fidelite/index.js';
import type { DependancesPaiement } from '../src/modules/paiement/paiements.js';
import { enregistrerRoutesPaiement } from '../src/modules/paiement/routes.js';
import type {
  DemandeLien,
  EtatLien,
  Lien,
  PrestatairePaiement,
} from '../src/modules/paiement/prestataire.js';
import { enregistrerRoutesPromotion } from '../src/modules/promotion/routes.js';
import { reservations } from '../src/modules/stock/index.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

class Papi implements PrestatairePaiement {
  readonly etats = new Map<string, EtatLien>();
  async creerLien(d: DemandeLien): Promise<Lien> {
    const jeton = `jeton-${d.reference}`;
    this.etats.set(d.reference, {
      lien: 'ACTIVE',
      tentative: null,
      methode: null,
      montant: d.montant,
      referencePrestataire: null,
      jetonNotification: jeton,
      message: null,
    });
    return {
      url: `https://payment-form.papi.mg/jp/payments/${d.reference}`,
      jetonNotification: jeton,
      expireLe: new Date(Date.now() + 3_600_000),
    };
  }
  async relire(reference: string): Promise<EtatLien | null> {
    return this.etats.get(reference) ?? null;
  }
  payer(reference: string) {
    const e = this.etats.get(reference)!;
    this.etats.set(reference, {
      ...e,
      lien: 'PAID',
      tentative: 'SUCCESS',
      methode: 'MVOLA',
      referencePrestataire: crypto.randomUUID(),
    });
  }
}

const papi = new Papi();
const DEPS: DependancesPaiement = {
  prestataire: papi,
  urlNotification: 'https://api.jp.test',
  urlRetour: 'https://jp.test/paiement/retour',
  modeTest: false,
};

let base: BaseDeTest;
let app: FastifyInstance;
const stockage = stockageMemoire('https://m.test');

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => {
      const limiteur = new Limiteur();
      enregistrerRoutesCatalogue(f, db, limiteur, stockage);
      enregistrerRoutesCommande(f, db, stockage, limiteur);
      enregistrerRoutesPaiement(f, db, DEPS, limiteur);
      enregistrerRoutesPromotion(f, db, limiteur);
      enregistrerRoutesFidelite(f, db, limiteur);
    },
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const CENTRE = shipping.ZONES_LIVRAISON[0].id;
const JOUR = 86_400_000;
type Entetes = Record<string, string>;
let numero = 800_000;

async function personne(prenom = 'Hanta') {
  const u = await base.prisma.user.create({
    data: { email: unEmailNeuf('cib'), firstName: prenom, language: 'fr' },
  });
  const s = await ouvrirUneSession(base.prisma, u.id);
  const adresse = await base.prisma.address.create({
    data: { userId: u.id, libelle: 'Maison', quartier: 'Isoraka' },
  });
  return { id: u.id, entetes: enTeteBearer(s.jetonAcces), adresse: adresse.id };
}
type Personne = Awaited<ReturnType<typeof personne>>;

/** Une boutique qui encaisse, une robe à 50 000 Ar, et cinq clientes déjà confirmées (elle classe). */
async function boutique() {
  const v = await personne('Miora');
  const shop = await base.prisma.shop.create({
    data: {
      userId: v.id,
      name: 'Miora',
      slug: `cib-${crypto.randomUUID()}`,
      verificationStatus: 'verified',
      mobileMoneyMsisdn: '0340000001',
    },
  });
  await base.prisma.deliveryRate.create({
    data: { shopId: shop.id, zoneId: CENTRE, amount: 3_000 },
  });
  const article = await base.prisma.article.create({
    data: {
      shopId: shop.id,
      universeKey: 'mode',
      name: 'Robe wax',
      priceAriary: 50_000,
      status: 'online',
      publishedAt: new Date(),
    },
  });
  const variant = await base.prisma.variant.create({
    data: { articleId: article.id, stockQuantity: 100 },
  });
  const b = { v, shop, article, variant };
  for (let i = 0; i < loyalty.CLIENTES_MIN; i += 1) await confirmees(b, await personne(`C${i}`), 1);
  return b;
}
type Boutique = Awaited<ReturnType<typeof boutique>>;

/** `n` commandes confirmées de 10 000 Ar chez la boutique (le palier suit). */
async function confirmees(b: Omit<Boutique, never>, c: Personne, n: number) {
  for (let i = 0; i < n; i += 1) {
    numero += 1;
    const o = await base.prisma.salesOrder.create({
      data: {
        numero: String(numero),
        buyerId: c.id,
        status: 'confirmed',
        origin: 'catalogue',
        universeKey: 'mode',
        deliveryMode: 'home',
        subtotal: 10_000,
        shippingFee: 0,
        total: 10_000,
        lignes: {
          create: [
            {
              variantId: b.variant.id,
              shopId: b.shop.id,
              quantity: 1,
              unitPrice: 10_000,
              commissionPerMille: 80,
              paymentTermsMode: 'commission',
            },
          ],
        },
      },
    });
    await base.prisma.$transaction((tx) => fidelite.rang.surConfirmee(tx, o.id, new Date()));
  }
}

const tierId = async (b: Boutique, nom: string) =>
  (await base.prisma.loyaltyTier.findFirstOrThrow({ where: { shopId: b.shop.id, name: nom } })).id;

const lancer = (e: Entetes, corps: promotion.PromotionCreateInput) =>
  app.inject({
    method: 'POST',
    url: promotion.PATHS.promotions,
    headers: { ...e, 'idempotency-key': crypto.randomUUID() },
    payload: corps,
  });

const dans = (ms: number) => new Date(Date.now() + ms).toISOString();

/** −20 % sur toute la boutique, réservé aux clientes Argent et plus. */
async function offreArgent(b: Boutique) {
  const r = await lancer(b.v.entetes, {
    type: 'percentage',
    value: 20,
    endsAt: dans(7 * JOUR),
    scope: 'shop',
    minTierId: await tierId(b, 'Argent'),
  });
  expect(r.statusCode).toBe(201);
  return promotion.PromotionSchema.parse(r.json());
}

async function reserver(c: Personne, b: Boutique, quantite = 1) {
  await reservations.reserver(
    base.prisma,
    { userId: c.id },
    { variantId: b.variant.id, quantity: quantite, origin: 'catalogue' },
  );
}

async function panier(c: Personne) {
  const r = await app.inject({
    method: 'GET',
    url: `${cart.PATHS.panier}?adresse=${c.adresse}`,
    headers: c.entetes,
  });
  return cart.CartSchema.parse(r.json());
}

async function commander(c: Personne, b: Boutique) {
  const r = await app.inject({
    method: 'POST',
    url: order.PATHS.commandes,
    headers: { ...c.entetes, 'idempotency-key': crypto.randomUUID() },
    payload: { shopId: b.shop.id, addressId: c.adresse },
  });
  expect(r.statusCode).toBe(201);
  return order.OrderSchema.parse(r.json());
}

async function payer(e: Entetes, c: order.Order) {
  await app.inject({
    method: 'POST',
    url: payment.PATHS.paiement(c.id),
    headers: { ...e, 'idempotency-key': crypto.randomUUID() },
  });
  papi.payer(`JP-${c.number}-1`);
  const v = await app.inject({ method: 'GET', url: payment.PATHS.paiement(c.id), headers: e });
  return payment.PaymentViewSchema.parse(v.json());
}

const fiche = (b: Boutique, e?: Entetes) =>
  app.inject({ method: 'GET', url: `/articles/${b.article.id}`, ...(e ? { headers: e } : {}) });

describe('F7.24 — une offre réservée au palier Argent', () => {
  it('jamais posée sur l’article ; seules les clientes éligibles sont prévenues, nommément', async () => {
    const b = await boutique();
    const argent = await personne('Argent');
    await confirmees(b, argent, 3);
    const bronze = await personne('Bronze');
    await confirmees(b, bronze, 1);
    const p = await offreArgent(b);
    expect([p.status, p.minTier?.name, p.articleCount]).toEqual(['active', 'Argent', 0]);
    const robe = await base.prisma.article.findUniqueOrThrow({ where: { id: b.article.id } });
    expect([robe.priceAriary, robe.originalPriceAriary]).toEqual([50_000, null]);
    const recues = await base.prisma.notification.findMany({
      where: { recipientId: { in: [argent.id, bronze.id] }, type: 'fidelite.offre' },
    });
    expect(recues.map((n) => [n.recipientId, n.title])).toEqual([
      [argent.id, 'Réservé aux clientes Argent de Miora'],
    ]);
  });

  it('la fiche : SON prix pour l’éligible (jamais en cache partagé) ; grisée pour les autres', async () => {
    const b = await boutique();
    const argent = await personne();
    await confirmees(b, argent, 3);
    await offreArgent(b);
    const moi = await fiche(b, argent.entetes);
    expect(moi.headers['cache-control']).toBe('private, no-store');
    expect(storefront.ArticlePublicSchema.parse(moi.json()).tierOffer).toEqual({
      priceAriary: 40_000,
      tierName: 'Argent',
      eligible: true,
    });
    const anonyme = storefront.ArticlePublicSchema.parse((await fiche(b)).json());
    expect(anonyme.tierOffer).toEqual({ priceAriary: 40_000, tierName: 'Argent', eligible: false });
    expect(anonyme.priceAriary).toBe(50_000);
  });

  it('panier et commande : la remise nommée, payée par la boutique ; JP ne paie rien', async () => {
    const b = await boutique();
    const argent = await personne();
    await confirmees(b, argent, 3);
    const p = await offreArgent(b);
    await reserver(argent, b);
    const g = (await panier(argent)).groups[0]!;
    expect([g.tierDiscountAriary, g.tierName, g.totalAriary]).toEqual([10_000, 'Argent', 43_000]);

    const c = await commander(argent, b);
    expect([c.tierDiscountAriary, c.referralDiscountAriary, c.totalAriary]).toEqual([
      10_000, 0, 43_000,
    ]);
    const ligne = await base.prisma.orderLine.findFirstOrThrow({ where: { orderId: c.id } });
    expect([ligne.lineDiscount, ligne.promotionId]).toEqual([10_000, p.id]);

    const pay = await payer(argent.entetes, c);
    const e = await base.prisma.ledgerEntry.findMany({ where: { paymentId: pay.paymentId } });
    // 43 000 encaissés ; 50 000 à 8 % : 4 000 de commission ; la boutique reçoit 39 000.
    expect(e.find((x) => x.account === 'shop')?.amount).toBe(39_000);
    expect(e.some((x) => x.type === 'remise_parrainage')).toBe(false);
  });

  it('R-U7 — filleule ET cliente Argent : la meilleure remise par ligne, jamais l’addition', async () => {
    const b = await boutique();
    const c = await personne();
    await confirmees(b, c, 3);
    const marraine = await personne();
    await base.prisma.referral.create({
      data: { type: 'acheteuse', sponsorId: marraine.id, refereeId: c.id, code: 'JPAB23CD' },
    });
    await offreArgent(b);
    await reserver(c, b);
    const o = await commander(c, b);
    // −20 % (10 000, boutique) bat −10 % de parrainage (5 000, JP).
    expect([o.tierDiscountAriary, o.referralDiscountAriary, o.totalAriary]).toEqual([
      10_000, 0, 43_000,
    ]);
    const s = await base.prisma.salesOrder.findUniqueOrThrow({ where: { id: o.id } });
    expect([s.discount, s.shopDiscount]).toEqual([10_000, 10_000]);
  });

  it('R-U5 — palier perdu entre le panier et la commande : la remise saute, la commande passe', async () => {
    const b = await boutique();
    const c = await personne();
    await confirmees(b, c, 3);
    await offreArgent(b);
    await reserver(c, b);
    expect((await panier(c)).groups[0]?.tierDiscountAriary).toBe(10_000);
    await base.prisma.shop.update({ where: { id: b.shop.id }, data: { loyaltyEnabled: false } });
    const o = await commander(c, b);
    expect([o.tierDiscountAriary, o.totalAriary]).toEqual([0, 53_000]);
  });

  it('refus : livraison offerte réservée, palier d’une autre boutique, fidélisation coupée', async () => {
    const b = await boutique();
    const argent = await tierId(b, 'Argent');
    const livraison = await lancer(b.v.entetes, {
      type: 'free_shipping',
      value: 0,
      endsAt: dans(JOUR),
      scope: 'shop',
      minTierId: argent,
    });
    expect(livraison.json().champs).toMatchObject({ promotion: 'livraison_pour_toutes' });
    const autre = await boutique();
    const r = await lancer(autre.v.entetes, {
      type: 'percentage',
      value: 10,
      endsAt: dans(JOUR),
      scope: 'shop',
      minTierId: argent,
    });
    expect(r.json().champs).toMatchObject({ minTierId: 'palier_inconnu' });
  });
});

describe('F7.9 — le code personnel', () => {
  const envoyer = (b: Boutique, c: Personne, corps: object) =>
    app.inject({
      method: 'POST',
      url: loyalty.PATHS.codes(c.id),
      headers: { ...b.v.entetes, 'idempotency-key': crypto.randomUUID() },
      payload: corps,
    });

  it('envoyé, notifié, posé tout seul, rendu si la commande est annulée (R-U6)', async () => {
    const b = await boutique();
    const c = await personne();
    await confirmees(b, c, 1);
    const r = await envoyer(b, c, { amountAriary: 5_000, days: 30 });
    expect(r.statusCode).toBe(201);
    const code = loyalty.PersonalCodeSchema.parse(r.json());
    expect(code.code).toMatch(loyalty.CODE_PERSONNEL);
    const note = await base.prisma.notification.findFirstOrThrow({
      where: { recipientId: c.id, type: 'fidelite.code' },
    });
    expect(note.title).toMatch(/^Miora vous offre 5.000 Ar$/);
    expect(note.body).toContain(code.code);

    // La vitrine (mon palier) le montre ; la fiche cliente aussi.
    const mien = loyalty.MyTierSchema.parse(
      (
        await app.inject({
          method: 'GET',
          url: loyalty.PATHS.monPalier(b.shop.slug),
          headers: c.entetes,
        })
      ).json(),
    );
    expect(mien.codes.map((x) => [x.code, x.status])).toEqual([[code.code, 'disponible']]);

    await reserver(c, b);
    expect((await panier(c)).groups[0]?.codeDiscountAriary).toBe(5_000);
    const o = await commander(c, b);
    expect([o.codeDiscountAriary, o.totalAriary]).toEqual([5_000, 48_000]);
    const statut = async () =>
      loyalty.CustomerDetailSchema.parse(
        (
          await app.inject({
            method: 'GET',
            url: loyalty.PATHS.cliente(c.id),
            headers: b.v.entetes,
          })
        ).json(),
      ).codes[0]?.status;
    expect(await statut()).toBe('reserve');

    await app.inject({
      method: 'POST',
      url: order.PATHS.annuler(o.id),
      headers: { ...c.entetes, 'idempotency-key': crypto.randomUUID() },
      payload: {},
    });
    expect(await statut()).toBe('disponible');

    await reserver(c, b);
    const o2 = await commander(c, b);
    expect(o2.codeDiscountAriary).toBe(5_000);
    await payer(c.entetes, o2);
    expect(await statut()).toBe('utilise');
    // Utilisé : la commande suivante ne le porte plus.
    await reserver(c, b);
    expect((await panier(c)).groups[0]?.codeDiscountAriary).toBe(0);
  });

  it('jamais une commande gratuite ; seulement à mes clientes ; montants bornés', async () => {
    const b = await boutique();
    const c = await personne();
    await confirmees(b, c, 1);
    expect((await envoyer(b, c, { amountAriary: 100 })).statusCode).toBe(400);
    const inconnue = await personne();
    expect((await envoyer(b, inconnue, { amountAriary: 5_000 })).statusCode).toBe(404);

    const petit = await base.prisma.article.create({
      data: {
        shopId: b.shop.id,
        universeKey: 'mode',
        name: 'Barrette',
        priceAriary: 3_000,
        status: 'online',
        publishedAt: new Date(),
      },
    });
    const v = await base.prisma.variant.create({ data: { articleId: petit.id, stockQuantity: 5 } });
    await envoyer(b, c, { amountAriary: 10_000 });
    await reservations.reserver(
      base.prisma,
      { userId: c.id },
      { variantId: v.id, quantity: 1, origin: 'catalogue' },
    );
    const o = await commander(c, b);
    // 3 000 d'articles : le code s'arrête à 2 900, 100 Ar restent (+ 3 000 de livraison).
    expect([o.codeDiscountAriary, o.totalAriary]).toEqual([2_900, 3_100]);
  });

  it('les codes ne sont pas des promotions de la liste ni du plafond', async () => {
    const b = await boutique();
    const c = await personne();
    await confirmees(b, c, 1);
    await envoyer(b, c, { amountAriary: 5_000 });
    const l = promotion.PromotionListSchema.parse(
      (
        await app.inject({ method: 'GET', url: promotion.PATHS.promotions, headers: b.v.entetes })
      ).json(),
    );
    expect(l.elements).toHaveLength(0);
  });
});
