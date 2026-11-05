/**
 * V2-9 (F7.12) — le parrainage : acheteuse (réduction de la filleule, bon de
 * la marraine) et boutique (commission réduite). Tout est payé par JP : la
 * boutique touche son dû complet, le grand livre le montre.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { order, payment, referral, shipping } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCommande } from '../src/modules/commande/routes.js';
import { enregistrerRoutesFidelite } from '../src/modules/fidelite/routes.js';
import { remiseLigne } from '../src/modules/fidelite/parrainage.js';
import type { DependancesPaiement } from '../src/modules/paiement/paiements.js';
import { enregistrerRoutesPaiement } from '../src/modules/paiement/routes.js';
import type {
  DemandeLien,
  EtatLien,
  Lien,
  PrestatairePaiement,
} from '../src/modules/paiement/prestataire.js';
import { reservations } from '../src/modules/stock/index.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

/** Un Papi minimal : un lien par référence, payé à la demande. */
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

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => {
      const limiteur = new Limiteur();
      enregistrerRoutesCommande(f, db, stockageMemoire('https://m.test'), limiteur);
      enregistrerRoutesPaiement(f, db, DEPS, limiteur);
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
type Entetes = Record<string, string>;

async function personne() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('par') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  const adresse = await base.prisma.address.create({
    data: { userId: u.id, libelle: 'Maison', quartier: 'Isoraka' },
  });
  return { id: u.id, entetes: enTeteBearer(s.jetonAcces), adresse: adresse.id };
}

/** Une boutique qui encaisse (3 000 Ar de livraison), pour `proprietaire` ou un compte neuf. */
async function boutique(proprietaire?: Awaited<ReturnType<typeof personne>>) {
  const v = proprietaire ?? (await personne());
  const shop = await base.prisma.shop.create({
    data: {
      userId: v.id,
      name: 'Miora',
      slug: `par-${crypto.randomUUID()}`,
      verificationStatus: 'verified',
      mobileMoneyMsisdn: '0340000001',
    },
  });
  await base.prisma.deliveryRate.create({
    data: { shopId: shop.id, zoneId: CENTRE, amount: 3_000 },
  });
  return { v, shop };
}

/** Un article de la boutique ; `avant` : le prix barré d'une promotion en cours. */
async function article(shopId: string, prix: number, avant: number | null = null) {
  const a = await base.prisma.article.create({
    data: {
      shopId,
      universeKey: 'mode',
      name: 'Robe wax',
      priceAriary: prix,
      originalPriceAriary: avant,
      promoEndsAt: avant === null ? null : new Date(Date.now() + 7 * 86_400_000),
      status: 'online',
      publishedAt: new Date(),
    },
  });
  return base.prisma.variant.create({ data: { articleId: a.id, stockQuantity: 20 } });
}

async function commander(
  a: { id: string; entetes: Entetes; adresse: string },
  shopId: string,
  lignes: readonly { variantId: string; quantite: number }[],
) {
  for (const l of lignes) {
    await reservations.reserver(
      base.prisma,
      { userId: a.id },
      { variantId: l.variantId, quantity: l.quantite, origin: 'catalogue' },
    );
  }
  const rep = await app.inject({
    method: 'POST',
    url: order.PATHS.commandes,
    headers: { ...a.entetes, 'idempotency-key': crypto.randomUUID() },
    payload: { shopId, addressId: a.adresse },
  });
  expect(rep.statusCode).toBe(201);
  return order.OrderSchema.parse(rep.json());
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

const poster = (entetes: Entetes, url: string, corps?: object) =>
  app.inject({
    method: 'POST',
    url,
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
    ...(corps ? { payload: corps } : {}),
  });

/** Payée, préparée, expédiée, puis « J'ai reçu » : confirmée. */
async function jusquAConfirmee(acheteuse: Entetes, vendeuse: Entetes, c: order.Order) {
  await payer(acheteuse, c);
  await poster(vendeuse, order.PATHS.boutiqueStatut(c.id), { status: 'preparing' });
  await poster(vendeuse, order.PATHS.boutiqueStatut(c.id), {
    status: 'shipped',
    method: 'main_propre',
  });
  const r = await poster(acheteuse, order.PATHS.recue(c.id));
  expect(r.json().status).toBe('confirmed');
}

const resume = async (entetes: Entetes) => {
  const r = await app.inject({ method: 'GET', url: referral.PATHS.parrainage, headers: entetes });
  expect(r.statusCode).toBe(200);
  return referral.ReferralSummarySchema.parse(r.json());
};

const rejoindre = (entetes: Entetes, code: string) =>
  app.inject({ method: 'POST', url: referral.PATHS.filleul, headers: entetes, payload: { code } });

/** Une marraine et sa filleule déjà rattachée (parrainage acheteuse). */
async function binome() {
  const m = await personne();
  const f = await personne();
  const { codes } = await resume(m.entetes);
  expect((await rejoindre(f.entetes, codes.acheteuse)).statusCode).toBe(201);
  return { m, f };
}

describe('R-U7 — la remise d’une ligne en promotion : la meilleure, jamais l’addition', () => {
  it('sans promotion : 10 % ; promotion plus forte : 0 ; plus faible : le complément', () => {
    expect(remiseLigne({ cle: 'a', quantite: 2, prixUnitaire: 25_000, prixAvant: null }, 10)).toBe(
      5_000,
    );
    // −3 000 de promotion contre 2 500 de parrainage : la promotion suffit.
    expect(
      remiseLigne({ cle: 'b', quantite: 1, prixUnitaire: 22_000, prixAvant: 25_000 }, 10),
    ).toBe(0);
    // −1 000 de promotion contre 2 500 : on ajoute 1 500, pas 2 500.
    expect(
      remiseLigne({ cle: 'c', quantite: 1, prixUnitaire: 24_000, prixAvant: 25_000 }, 10),
    ).toBe(1_500);
  });
});

describe('F7.12 — rejoindre une marraine', () => {
  it('un code par personne, stable ; la filleule tape en minuscules avec des espaces', async () => {
    const m = await personne();
    const a = await resume(m.entetes);
    expect(a.codes.acheteuse).toMatch(referral.CODE_PARRAINAGE);
    expect(a.codes.boutique).toBeNull();
    expect((await resume(m.entetes)).codes.acheteuse).toBe(a.codes.acheteuse);
    expect(a.rules).toMatchObject({ discountPercent: 10, discountMaxAriary: 10_000 });

    const f = await personne();
    const saisi = `${a.codes.acheteuse.slice(0, 4).toLowerCase()} ${a.codes.acheteuse.slice(4)}`;
    const r = await rejoindre(f.entetes, saisi);
    expect(r.statusCode).toBe(201);
    const s = referral.ReferralSummarySchema.parse(r.json());
    expect(s.invitee).toEqual([{ type: 'acheteuse', status: 'pending' }]);
    expect(s.discountAvailable).toBe(true);
    expect((await resume(m.entetes)).filleules.acheteuse).toEqual({ pending: 1, validated: 0 });
  });

  it('refus nommés : soi-même, déjà parrainée, code inconnu, mauvais format, sans boutique', async () => {
    const { m, f } = await binome();
    const { codes } = await resume(m.entetes);
    expect((await rejoindre(m.entetes, codes.acheteuse)).json().code).toBe('PARRAINAGE_SOI');
    const autre = await personne();
    const code2 = (await resume(autre.entetes)).codes.acheteuse;
    expect((await rejoindre(f.entetes, code2)).json().code).toBe('PARRAINAGE_DEJA');
    expect((await rejoindre(f.entetes, 'JPZZZZZZ')).statusCode).toBe(404);
    expect((await rejoindre(f.entetes, 'pas-un-code')).statusCode).toBe(400);

    const { v } = await boutique();
    const codeBoutique = (await resume(v.entetes)).codes.boutique!;
    expect(codeBoutique).toMatch(referral.CODE_PARRAINAGE);
    expect((await rejoindre(autre.entetes, codeBoutique)).json().code).toBe(
      'PARRAINAGE_SANS_BOUTIQUE',
    );
  });

  it('trop tard : une commande déjà passée', async () => {
    const m = await personne();
    const { codes } = await resume(m.entetes);
    const f = await personne();
    const { shop } = await boutique();
    const robe = await article(shop.id, 25_000);
    await commander(f, shop.id, [{ variantId: robe.id, quantite: 1 }]);
    const r = await rejoindre(f.entetes, codes.acheteuse);
    expect([r.statusCode, r.json().code]).toEqual([409, 'PARRAINAGE_TROP_TARD']);
  });
});

describe('F7.12 — la première commande de la filleule', () => {
  it('10 % par ligne, R-U7 sur la ligne en promotion, total et lignes justes', async () => {
    const { f } = await binome();
    const { shop } = await boutique();
    const robe = await article(shop.id, 25_000);
    const promo = await article(shop.id, 22_000, 25_000);
    const c = await commander(f, shop.id, [
      { variantId: robe.id, quantite: 2 },
      { variantId: promo.id, quantite: 1 },
    ]);
    // 50 000 + 22 000 d'articles, 3 000 de livraison ; 5 000 de remise (rien sur la promo).
    expect(c.referralDiscountAriary).toBe(5_000);
    expect(c.creditAriary).toBe(0);
    expect(c.totalAriary).toBe(72_000 + 3_000 - 5_000);
    expect(c.lines.map((l) => l.lineDiscountAriary).sort((x, y) => x - y)).toEqual([0, 5_000]);
  });

  it('le plafond : 10 000 Ar, quel que soit le panier', async () => {
    const { f } = await binome();
    const { shop } = await boutique();
    const robe = await article(shop.id, 40_000);
    const c = await commander(f, shop.id, [{ variantId: robe.id, quantite: 4 }]);
    expect(c.referralDiscountAriary).toBe(10_000);
    expect(c.totalAriary).toBe(160_000 + 3_000 - 10_000);
  });

  it('payée : la boutique touche son dû complet, JP inscrit la remise au débit', async () => {
    const { f } = await binome();
    const { shop } = await boutique();
    const robe = await article(shop.id, 25_000);
    const c = await commander(f, shop.id, [{ variantId: robe.id, quantite: 2 }]);
    const p = await payer(f.entetes, c);
    expect([p.amountAriary, p.orderStatus]).toEqual([48_000, 'paid']);
    const e = await base.prisma.ledgerEntry.findMany({ where: { paymentId: p.paymentId } });
    const ligne = (type: string, compte: string) =>
      e.filter((x) => x.type === type && x.account === compte).map((x) => [x.amount, x.direction]);
    // 50 000 à 80 ‰ : 4 000 de commission ; la boutique touche 53 000 − 4 000.
    expect(ligne('encaissement', 'shop')).toEqual([[49_000, 'credit']]);
    expect(ligne('encaissement', 'jp_commission')).toEqual([[4_000, 'credit']]);
    expect(ligne('remise_parrainage', 'jp_commission')).toEqual([[5_000, 'debit']]);
    const solde = e.reduce((s, x) => s + (x.direction === 'credit' ? x.amount : -x.amount), 0);
    expect(solde).toBe(48_000);
  });

  it('confirmée : le parrainage validé, la marraine reçoit un bon de 5 000 Ar pour 90 jours', async () => {
    const { m, f } = await binome();
    const { v, shop } = await boutique();
    const robe = await article(shop.id, 25_000);
    const c = await commander(f, shop.id, [{ variantId: robe.id, quantite: 2 }]);
    await jusquAConfirmee(f.entetes, v.entetes, c);

    const s = await resume(m.entetes);
    expect(s.filleules.acheteuse).toEqual({ pending: 0, validated: 1 });
    expect(s.vouchers).toHaveLength(1);
    expect(s.vouchers[0]).toMatchObject({ amountAriary: 5_000, status: 'disponible' });
    const jours = (Date.parse(s.vouchers[0]!.expiresAt) - Date.now()) / 86_400_000;
    expect(Math.round(jours)).toBe(90);
    expect(
      await base.prisma.notification.count({
        where: { recipientId: m.id, type: 'parrainage.bon' },
      }),
    ).toBe(1);
    expect((await resume(f.entetes)).invitee).toEqual([{ type: 'acheteuse', status: 'validated' }]);

    // La seconde commande de la filleule : plus de réduction.
    const c2 = await commander(f, shop.id, [{ variantId: robe.id, quantite: 1 }]);
    expect(c2.referralDiscountAriary).toBe(0);
  });

  it('le bon de la marraine : posé sur sa commande, rendu si elle l’annule, repris ensuite', async () => {
    const { m, f } = await binome();
    const { v, shop } = await boutique();
    const robe = await article(shop.id, 25_000);
    await jusquAConfirmee(
      f.entetes,
      v.entetes,
      await commander(f, shop.id, [{ variantId: robe.id, quantite: 2 }]),
    );

    const autre = await boutique();
    const pagne = await article(autre.shop.id, 20_000);
    const c = await commander(m, autre.shop.id, [{ variantId: pagne.id, quantite: 1 }]);
    expect([c.creditAriary, c.totalAriary]).toEqual([5_000, 20_000 + 3_000 - 5_000]);
    expect((await resume(m.entetes)).vouchers[0]?.status).toBe('reserve');

    await poster(m.entetes, order.PATHS.annuler(c.id), {});
    expect((await resume(m.entetes)).vouchers[0]?.status).toBe('disponible');

    const c2 = await commander(m, autre.shop.id, [{ variantId: pagne.id, quantite: 1 }]);
    expect(c2.creditAriary).toBe(5_000);
    await payer(m.entetes, c2);
    expect((await resume(m.entetes)).vouchers[0]?.status).toBe('utilise');
  });

  it('sous le minimum de 10 000 Ar d’articles : le bon attend', async () => {
    const { m, f } = await binome();
    const { v, shop } = await boutique();
    const robe = await article(shop.id, 25_000);
    await jusquAConfirmee(
      f.entetes,
      v.entetes,
      await commander(f, shop.id, [{ variantId: robe.id, quantite: 2 }]),
    );
    const petit = await article(shop.id, 8_000);
    const c = await commander(m, shop.id, [{ variantId: petit.id, quantite: 1 }]);
    expect(c.creditAriary).toBe(0);
    expect((await resume(m.entetes)).vouchers[0]?.status).toBe('disponible');
  });

  it('annulée après paiement : la remise revient à JP, la réduction redevient disponible', async () => {
    const { f } = await binome();
    const { shop } = await boutique();
    const robe = await article(shop.id, 25_000);
    const c = await commander(f, shop.id, [{ variantId: robe.id, quantite: 2 }]);
    const p = await payer(f.entetes, c);
    const r = await poster(f.entetes, order.PATHS.annuler(c.id), { reason: 'plus_besoin' });
    expect(r.json().status).toBe('refunded');

    const e = await base.prisma.ledgerEntry.findMany({ where: { paymentId: p.paymentId } });
    const jp = e
      .filter((x) => x.account === 'jp_commission')
      .reduce((s, x) => s + (x.direction === 'credit' ? x.amount : -x.amount), 0);
    const boutiqueSolde = e
      .filter((x) => x.account === 'shop')
      .reduce((s, x) => s + (x.direction === 'credit' ? x.amount : -x.amount), 0);
    // Tout est contre-passé : ni JP ni la boutique ne gardent quoi que ce soit.
    expect([jp, boutiqueSolde]).toEqual([0, 0]);
    expect(e.find((x) => x.type === 'annulation_remise')).toMatchObject({
      amount: 5_000,
      direction: 'credit',
    });
    expect(e.find((x) => x.type === 'remboursement_du')?.amount).toBe(48_000);
    expect((await resume(f.entetes)).discountAvailable).toBe(true);
  });
});

describe('F7.12 — le parrainage boutique', () => {
  it('la première vente de la filleule : commission de la marraine divisée par deux, 30 jours', async () => {
    const marraine = await boutique();
    const { codes } = await resume(marraine.v.entetes);
    const filleule = await boutique();
    const r = await rejoindre(filleule.v.entetes, codes.boutique!);
    expect(r.statusCode).toBe(201);
    expect((await resume(marraine.v.entetes)).filleules.boutique).toEqual({
      pending: 1,
      validated: 0,
    });

    // Avant la première vente : la commission pleine (80 ‰).
    const cliente = await personne();
    const robeM = await article(marraine.shop.id, 25_000);
    const avant = await commander(cliente, marraine.shop.id, [
      { variantId: robeM.id, quantite: 1 },
    ]);
    const tauxAvant = await base.prisma.orderLine.findFirstOrThrow({
      where: { orderId: avant.id },
      select: { commissionPerMille: true },
    });
    expect(tauxAvant.commissionPerMille).toBe(80);

    // La filleule vend.
    const robeF = await article(filleule.shop.id, 25_000);
    const vente = await commander(cliente, filleule.shop.id, [
      { variantId: robeF.id, quantite: 1 },
    ]);
    await payer(cliente.entetes, vente);
    const s = await resume(marraine.v.entetes);
    expect(s.filleules.boutique).toEqual({ pending: 0, validated: 1 });
    const jours = (Date.parse(s.commissionReducedUntil!) - Date.now()) / 86_400_000;
    expect(Math.round(jours)).toBe(30);
    expect(
      await base.prisma.notification.count({
        where: { recipientId: marraine.v.id, type: 'parrainage.boutique' },
      }),
    ).toBe(1);

    // Après : 40 ‰ sur les nouvelles commandes de la marraine.
    const autre = await personne();
    const apres = await commander(autre, marraine.shop.id, [{ variantId: robeM.id, quantite: 1 }]);
    const tauxApres = await base.prisma.orderLine.findFirstOrThrow({
      where: { orderId: apres.id },
      select: { commissionPerMille: true },
    });
    expect(tauxApres.commissionPerMille).toBe(40);
  });

  it('trop tard : une boutique qui a déjà vendu', async () => {
    const marraine = await boutique();
    const { codes } = await resume(marraine.v.entetes);
    const filleule = await boutique();
    const cliente = await personne();
    const robe = await article(filleule.shop.id, 25_000);
    await payer(
      cliente.entetes,
      await commander(cliente, filleule.shop.id, [{ variantId: robe.id, quantite: 1 }]),
    );
    expect((await rejoindre(filleule.v.entetes, codes.boutique!)).json().code).toBe(
      'PARRAINAGE_TROP_TARD',
    );
  });
});
