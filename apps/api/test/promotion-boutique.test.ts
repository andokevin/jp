/**
 * V2-10 — la promotion boutique (F7.22, F7.8, F7.23, F7.26 ; R-U2 à R-U12).
 * Les prix sont posés sur les articles ; la livraison offerte se calcule au
 * panier ; le travailleur démarre, rattrape et termine.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { cart, order, payment, promotion, shipping } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCommande } from '../src/modules/commande/routes.js';
import { lire as lireVitrine } from '../src/modules/catalogue/vitrine.js';
import type { DependancesPaiement } from '../src/modules/paiement/paiements.js';
import { enregistrerRoutesPaiement } from '../src/modules/paiement/routes.js';
import type {
  DemandeLien,
  EtatLien,
  Lien,
  PrestatairePaiement,
} from '../src/modules/paiement/prestataire.js';
import { service as promotions } from '../src/modules/promotion/index.js';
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
      enregistrerRoutesCommande(f, db, stockage, limiteur);
      enregistrerRoutesPaiement(f, db, DEPS, limiteur);
      enregistrerRoutesPromotion(f, db, limiteur);
    },
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const CENTRE = shipping.ZONES_LIVRAISON[0].id;
const HEURE = 3_600_000;
const JOUR = 24 * HEURE;
const dans = (ms: number, depuis = Date.now()) => new Date(depuis + ms).toISOString();
type Entetes = Record<string, string>;

async function personne() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('pro'), language: 'fr' } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  const adresse = await base.prisma.address.create({
    data: { userId: u.id, libelle: 'Maison', quartier: 'Isoraka' },
  });
  return { id: u.id, entetes: enTeteBearer(s.jetonAcces), adresse: adresse.id };
}

async function boutique() {
  const v = await personne();
  const shop = await base.prisma.shop.create({
    data: {
      userId: v.id,
      name: 'Miora',
      slug: `pro-${crypto.randomUUID()}`,
      verificationStatus: 'verified',
      mobileMoneyMsisdn: '0340000001',
    },
  });
  await base.prisma.deliveryRate.create({
    data: { shopId: shop.id, zoneId: CENTRE, amount: 3_000 },
  });
  return { v, shop };
}

async function article(
  shopId: string,
  prix: number,
  o: { categoryId?: string; avant?: number; finPromo?: Date } = {},
) {
  const a = await base.prisma.article.create({
    data: {
      shopId,
      universeKey: 'mode',
      name: `Robe ${prix}`,
      priceAriary: prix,
      originalPriceAriary: o.avant ?? null,
      promoEndsAt: o.avant ? (o.finPromo ?? new Date(Date.now() + 20 * JOUR)) : null,
      categoryId: o.categoryId ?? null,
      status: 'online',
      publishedAt: new Date(),
    },
  });
  const v = await base.prisma.variant.create({ data: { articleId: a.id, stockQuantity: 20 } });
  return { a, v };
}

const prix = (id: string) =>
  base.prisma.article.findUniqueOrThrow({
    where: { id },
    select: { priceAriary: true, originalPriceAriary: true, promotionId: true },
  });

const lancer = (entetes: Entetes, corps: promotion.PromotionCreateInput) =>
  app.inject({
    method: 'POST',
    url: promotion.PATHS.promotions,
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
    payload: corps,
  });

const apercu = (entetes: Entetes, corps: promotion.PromotionCreateInput) =>
  app.inject({ method: 'POST', url: promotion.PATHS.apercu, headers: entetes, payload: corps });

const arreter = (entetes: Entetes, id: string) =>
  app.inject({ method: 'POST', url: promotion.PATHS.arret(id), headers: entetes });

async function suivre(abonnee: string, proprietaire: string) {
  await base.prisma.follow.create({
    data: { followerId: abonnee, followedId: proprietaire, type: 'shop' },
  });
}

async function commander(
  a: Awaited<ReturnType<typeof personne>>,
  shopId: string,
  variantIds: string[],
) {
  for (const variantId of variantIds) {
    await reservations.reserver(
      base.prisma,
      { userId: a.id },
      { variantId, quantity: 1, origin: 'catalogue' },
    );
  }
  const panier = await app.inject({
    method: 'GET',
    url: `${cart.PATHS.panier}?adresse=${a.adresse}`,
    headers: a.entetes,
  });
  const rep = await app.inject({
    method: 'POST',
    url: order.PATHS.commandes,
    headers: { ...a.entetes, 'idempotency-key': crypto.randomUUID() },
    payload: { shopId, addressId: a.adresse },
  });
  expect(rep.statusCode).toBe(201);
  return {
    panier: cart.CartSchema.parse(panier.json()),
    commande: order.OrderSchema.parse(rep.json()),
  };
}

async function payer(entetes: Entetes, c: order.Order) {
  await app.inject({
    method: 'POST',
    url: payment.PATHS.paiement(c.id),
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
  });
  papi.payer(`JP-${c.number}-1`);
  const v = await app.inject({
    method: 'GET',
    url: payment.PATHS.paiement(c.id),
    headers: entetes,
  });
  return payment.PaymentViewSchema.parse(v.json());
}

describe('R-U9 — le prix promotionnel, en entiers', () => {
  it('pourcentage arrondi en faveur de l’acheteuse ; jamais sous 100 Ar', () => {
    expect(promotion.prixPromo(50_000, 'percentage', 20)).toBe(40_000);
    expect(promotion.prixPromo(999, 'percentage', 15)).toBe(849); // 149,85 → 150 de remise
    expect(promotion.prixPromo(25_000, 'amount', 5_000)).toBe(20_000);
    expect(promotion.prixPromo(3_000, 'amount', 5_000)).toBeNull();
    expect(promotion.prixPromo(25_000, 'free_shipping', 0)).toBeNull();
  });
});

describe('F7.22 — l’aperçu (R-U10) et les refus', () => {
  it('le net sur l’article le plus cher ; F7.26 et les prix trop bas comptés à part', async () => {
    const { v, shop } = await boutique();
    await article(shop.id, 50_000);
    await article(shop.id, 4_000);
    // Déjà à −50 % jusqu'à dans 20 jours : plus avantageux et plus long.
    await article(shop.id, 10_000, { avant: 20_000 });
    const fan = await personne();
    await suivre(fan.id, v.id);

    const r = await apercu(v.entetes, {
      type: 'amount',
      value: 5_000,
      endsAt: dans(7 * JOUR),
      scope: 'shop',
    });
    expect(r.statusCode).toBe(200);
    const p = promotion.PromotionPreviewSchema.parse(r.json());
    // 50 000 → 45 000 ; 8 % de commission : 3 600 ; net 41 400.
    expect(p.example).toEqual({
      name: 'Robe 50000',
      priceAriary: 50_000,
      newPriceAriary: 45_000,
      commissionAriary: 3_600,
      netAriary: 41_400,
    });
    expect([p.articleCount, p.tooLowCount, p.betterPromoCount, p.followers]).toEqual([3, 1, 1, 1]);
    expect(p.commissionPerMille).toBe(80);
  });

  it('R-U12 : au-delà de 50 %, confirmation ; au-delà de 90 %, refus ; périmètre incomplet', async () => {
    const { v } = await boutique();
    const base = { type: 'percentage' as const, endsAt: dans(2 * JOUR), scope: 'shop' as const };
    expect((await lancer(v.entetes, { ...base, value: 60 })).json().champs).toMatchObject({
      promotion: 'confirmation_requise',
    });
    expect((await lancer(v.entetes, { ...base, value: 95 })).statusCode).toBe(400);
    expect((await lancer(v.entetes, { ...base, value: 20, scope: 'selection' })).statusCode).toBe(
      400,
    );
    expect(
      (
        await lancer(v.entetes, {
          type: 'free_shipping',
          value: 0,
          endsAt: dans(JOUR),
          scope: 'category',
          categoryId: crypto.randomUUID(),
        })
      ).json().champs,
    ).toMatchObject({ promotion: 'livraison_toute_boutique' });
    expect(
      (await lancer(v.entetes, { ...base, value: 60, confirmHighDiscount: true })).statusCode,
    ).toBe(201);
  });

  it('sans boutique : 403 ; une promotion d’une autre boutique : 404', async () => {
    const x = await personne();
    expect(
      (
        await lancer(x.entetes, {
          type: 'percentage',
          value: 10,
          endsAt: dans(JOUR),
          scope: 'shop',
        })
      ).statusCode,
    ).toBe(403);
    const a = await boutique();
    const b = await boutique();
    const p = (
      await lancer(a.v.entetes, {
        type: 'percentage',
        value: 10,
        endsAt: dans(JOUR),
        scope: 'shop',
      })
    ).json();
    expect((await arreter(b.v.entetes, p.id)).statusCode).toBe(404);
  });
});

describe('F7.22 — lancer, arrêter', () => {
  it('immédiate : les prix posés (R-U2), la promotion d’article plus avantageuse gardée (F7.26)', async () => {
    const { v, shop } = await boutique();
    const robe = await article(shop.id, 50_000);
    const soldee = await article(shop.id, 10_000, { avant: 20_000 });
    const r = await lancer(v.entetes, {
      type: 'percentage',
      value: 20,
      endsAt: dans(3 * JOUR),
      scope: 'shop',
      notifyFollowers: false,
    });
    expect(r.statusCode).toBe(201);
    const p = promotion.PromotionSchema.parse(r.json());
    expect([p.status, p.articleCount]).toEqual(['active', 1]);
    expect(await prix(robe.a.id)).toEqual({
      priceAriary: 40_000,
      originalPriceAriary: 50_000,
      promotionId: p.id,
    });
    expect(await prix(soldee.a.id)).toMatchObject({ priceAriary: 10_000, promotionId: null });

    // Arrêter : le prix d'avant revient, seulement là où elle l'avait posé (R-U11).
    const fin = promotion.PromotionSchema.parse((await arreter(v.entetes, p.id)).json());
    expect([fin.status, fin.articleCount]).toEqual(['ended', 0]);
    expect(await prix(robe.a.id)).toEqual({
      priceAriary: 50_000,
      originalPriceAriary: null,
      promotionId: null,
    });
    expect((await prix(soldee.a.id)).priceAriary).toBe(10_000);
    // Rejouer l'arrêt ne change rien.
    expect((await arreter(v.entetes, p.id)).json().status).toBe('ended');
  });

  it('F7.26 : une promotion d’article moins avantageuse qui finit avant est remplacée', async () => {
    const { v, shop } = await boutique();
    const a = await article(shop.id, 45_000, {
      avant: 50_000,
      finPromo: new Date(Date.now() + JOUR),
    });
    const p = (
      await lancer(v.entetes, {
        type: 'percentage',
        value: 30,
        endsAt: dans(3 * JOUR),
        scope: 'shop',
        notifyFollowers: false,
      })
    ).json();
    expect(await prix(a.a.id)).toEqual({
      priceAriary: 35_000,
      originalPriceAriary: 50_000,
      promotionId: p.id,
    });
  });

  it('sélection et catégorie (avec ses sous-catégories) : seulement leurs articles', async () => {
    const { v, shop } = await boutique();
    const robes = await base.prisma.category.create({
      data: { universeKey: 'mode', nameFr: 'Robes', nameMg: 'Akanjo', nameEn: 'Dresses' },
    });
    const longues = await base.prisma.category.create({
      data: {
        universeKey: 'mode',
        parentId: robes.id,
        nameFr: 'Longues',
        nameMg: 'Lava',
        nameEn: 'Long',
      },
    });
    const dansCat = await article(shop.id, 30_000, { categoryId: longues.id });
    const horsCat = await article(shop.id, 30_000);
    await lancer(v.entetes, {
      type: 'amount',
      value: 3_000,
      endsAt: dans(JOUR),
      scope: 'category',
      categoryId: robes.id,
      notifyFollowers: false,
    });
    expect((await prix(dansCat.a.id)).priceAriary).toBe(27_000);
    expect((await prix(horsCat.a.id)).priceAriary).toBe(30_000);

    const choisi = await article(shop.id, 20_000);
    await lancer(v.entetes, {
      type: 'percentage',
      value: 10,
      endsAt: dans(JOUR),
      scope: 'selection',
      articleIds: [choisi.a.id],
      notifyFollowers: false,
    });
    expect((await prix(choisi.a.id)).priceAriary).toBe(18_000);
    expect((await prix(horsCat.a.id)).priceAriary).toBe(27_000 + 3_000);
  });

  it('une sélection d’articles d’une autre boutique est refusée', async () => {
    const a = await boutique();
    const b = await boutique();
    const autre = await article(b.shop.id, 20_000);
    const r = await lancer(a.v.entetes, {
      type: 'percentage',
      value: 10,
      endsAt: dans(JOUR),
      scope: 'selection',
      articleIds: [autre.a.id],
    });
    expect(r.statusCode).toBe(400);
  });

  it('dix au plus en même temps', async () => {
    const { v } = await boutique();
    for (let i = 0; i < promotion.SELECTION_MAX / 10; i += 1) {
      expect(
        (
          await lancer(v.entetes, {
            type: 'percentage',
            value: 10,
            endsAt: dans(JOUR),
            scope: 'shop',
            notifyFollowers: false,
          })
        ).statusCode,
      ).toBe(201);
    }
    const r = await lancer(v.entetes, {
      type: 'percentage',
      value: 10,
      endsAt: dans(JOUR),
      scope: 'shop',
      notifyFollowers: false,
    });
    expect([r.statusCode, r.json().code]).toEqual([409, 'PROMOTIONS_TROP']);
  });
});

describe('F7.8 — programmée ; le travailleur', () => {
  it('démarre à son heure, prévient une seule fois (R-U3), rattrape, termine (R-U11)', async () => {
    const { v, shop } = await boutique();
    const fan = await personne();
    await suivre(fan.id, v.id);
    const robe = await article(shop.id, 50_000);
    const t0 = Date.now();
    const p = promotion.PromotionSchema.parse(
      (
        await lancer(v.entetes, {
          type: 'percentage',
          value: 20,
          startsAt: dans(2 * HEURE, t0),
          endsAt: dans(2 * JOUR, t0),
          scope: 'shop',
        })
      ).json(),
    );
    expect(p.status).toBe('scheduled');
    expect((await prix(robe.a.id)).priceAriary).toBe(50_000);

    const apres = new Date(t0 + 2 * HEURE + 60_000);
    await promotions.promotions.balayer(base.prisma, apres);
    expect((await prix(robe.a.id)).priceAriary).toBe(40_000);
    // Un second passage (planificateur relancé) : aucune nouvelle notification.
    await promotions.promotions.balayer(base.prisma, apres);
    const recues = await base.prisma.notification.findMany({
      where: { recipientId: fan.id, type: 'abonnement.promo' },
    });
    expect(recues).toHaveLength(1);
    expect(recues[0]?.title).toBe('Miora : −20 %');
    expect(recues[0]?.data).toMatchObject({ promotionId: p.id, shopSlug: shop.slug });

    // Un article publié pendant la promotion la prend au passage suivant.
    const nouveau = await article(shop.id, 30_000);
    await promotions.promotions.balayer(base.prisma, apres);
    expect((await prix(nouveau.a.id)).priceAriary).toBe(24_000);

    // La fin : les prix d'avant reviennent.
    await promotions.promotions.balayer(base.prisma, new Date(t0 + 2 * JOUR + 60_000));
    expect((await prix(robe.a.id)).priceAriary).toBe(50_000);
    expect((await prix(nouveau.a.id)).priceAriary).toBe(30_000);
    expect((await base.prisma.promotion.findUniqueOrThrow({ where: { id: p.id } })).status).toBe(
      'ended',
    );
  });

  it('programmée puis arrêtée avant de commencer : annulée, rien n’a bougé', async () => {
    const { v, shop } = await boutique();
    const robe = await article(shop.id, 50_000);
    const p = (
      await lancer(v.entetes, {
        type: 'percentage',
        value: 20,
        startsAt: dans(3 * HEURE),
        endsAt: dans(JOUR),
        scope: 'shop',
      })
    ).json();
    expect((await arreter(v.entetes, p.id)).json().status).toBe('cancelled');
    expect((await prix(robe.a.id)).priceAriary).toBe(50_000);
  });
});

describe('F7.23 / R-U4 — les abonnées', () => {
  it('au-delà de trois promotions en 24 h : un seul message regroupé, dont le compte monte', async () => {
    const fan = await personne();
    const boutiques = [];
    for (let i = 0; i < 5; i += 1) {
      const b = await boutique();
      await suivre(fan.id, b.v.id);
      boutiques.push(b);
    }
    for (const b of boutiques) {
      await lancer(b.v.entetes, {
        type: 'percentage',
        value: 10,
        endsAt: dans(JOUR),
        scope: 'shop',
      });
    }
    const individuelles = await base.prisma.notification.count({
      where: { recipientId: fan.id, type: 'abonnement.promo' },
    });
    const regroupees = await base.prisma.notification.findMany({
      where: { recipientId: fan.id, type: 'abonnement.promos' },
    });
    expect(individuelles).toBe(3);
    expect(regroupees).toHaveLength(1);
    expect(regroupees[0]?.title).toBe('5 boutiques suivies en promotion');
  });

  it('les promotions coupées pour une boutique (R-Q6) : rien', async () => {
    const fan = await personne();
    const b = await boutique();
    await base.prisma.follow.create({
      data: { followerId: fan.id, followedId: b.v.id, type: 'shop', promoNotifications: false },
    });
    await lancer(b.v.entetes, { type: 'percentage', value: 10, endsAt: dans(JOUR), scope: 'shop' });
    expect(await base.prisma.notification.count({ where: { recipientId: fan.id } })).toBe(0);
  });
});

describe('F7.22 — au panier, à la commande, à la vitrine', () => {
  it('livraison offerte dès 30 000 Ar : le panier l’annonce, la commande la fige, la boutique la paie', async () => {
    const { v, shop } = await boutique();
    await lancer(v.entetes, {
      type: 'free_shipping',
      value: 0,
      minOrderAriary: 30_000,
      endsAt: dans(JOUR),
      scope: 'shop',
      notifyFollowers: false,
    });
    const robe = await article(shop.id, 25_000);
    const jupe = await article(shop.id, 25_000);

    const petite = await personne();
    const p1 = await commander(petite, shop.id, [robe.v.id]);
    expect(p1.panier.groups[0]).toMatchObject({
      shippingDiscountAriary: 0,
      freeShippingFromAriary: 30_000,
      totalAriary: 28_000,
    });

    const grande = await personne();
    const { panier, commande } = await commander(grande, shop.id, [robe.v.id, jupe.v.id]);
    expect(panier.groups[0]).toMatchObject({ shippingDiscountAriary: 3_000, totalAriary: 50_000 });
    expect([panier.shippingDiscountAriary, panier.totalAriary]).toEqual([3_000, 50_000]);
    expect([
      commande.shippingFeeAriary,
      commande.shippingDiscountAriary,
      commande.totalAriary,
    ]).toEqual([3_000, 3_000, 50_000]);

    // 50 000 payés : 4 000 de commission, 46 000 pour la boutique.
    const pay = await payer(grande.entetes, commande);
    const e = await base.prisma.ledgerEntry.findMany({ where: { paymentId: pay.paymentId } });
    expect(e.find((x) => x.account === 'shop')?.amount).toBe(46_000);
  });

  it('la ligne garde sa promotion (R-U7) ; les résultats comptent la vente', async () => {
    const { v, shop } = await boutique();
    const robe = await article(shop.id, 50_000);
    const p = (
      await lancer(v.entetes, {
        type: 'percentage',
        value: 20,
        endsAt: dans(JOUR),
        scope: 'shop',
        notifyFollowers: false,
      })
    ).json();
    const a = await personne();
    const { commande } = await commander(a, shop.id, [robe.v.id]);
    expect(commande.lines[0]?.unitPriceAriary).toBe(40_000);
    const ligne = await base.prisma.orderLine.findFirstOrThrow({ where: { orderId: commande.id } });
    expect(ligne.promotionId).toBe(p.id);
    await payer(a.entetes, commande);
    const vue = promotion.PromotionSchema.parse(
      (
        await app.inject({
          method: 'GET',
          url: promotion.PATHS.promotion(p.id),
          headers: v.entetes,
        })
      ).json(),
    );
    expect(vue.results).toMatchObject({ orders: 1, salesAriary: 40_000 });
    const liste = promotion.PromotionListSchema.parse(
      (
        await app.inject({ method: 'GET', url: promotion.PATHS.promotions, headers: v.entetes })
      ).json(),
    );
    expect(liste.elements.map((x) => x.id)).toContain(p.id);
  });

  it('la vitrine annonce les promotions en cours', async () => {
    const { v, shop } = await boutique();
    await article(shop.id, 50_000);
    await lancer(v.entetes, {
      type: 'percentage',
      value: 15,
      endsAt: dans(JOUR),
      scope: 'shop',
      notifyFollowers: false,
    });
    const vitrine = await lireVitrine(base.prisma, stockage, shop.slug, 20);
    expect(vitrine.promotions).toHaveLength(1);
    expect(vitrine.promotions[0]).toMatchObject({ type: 'percentage', value: 15, scope: 'shop' });
    expect(vitrine.articles.elements[0]?.promo?.percent).toBe(15);
  });
});
