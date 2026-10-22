/**
 * F3.8 — l'acheteuse annule ; F3.9 — la boutique annule.
 * Specs : docs/specs/F3.8-annulation-acheteuse.md §5, F3.9-annulation-boutique.md §6
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { order, payment, shipping } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCommande } from '../src/modules/commande/routes.js';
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
      enregistrerRoutesCommande(f, db, stockageMemoire('https://m.test'), new Limiteur());
      enregistrerRoutesPaiement(f, db, DEPS, new Limiteur());
    },
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const CENTRE = shipping.ZONES_LIVRAISON[0].id;

async function acheteuse() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('ann') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  const adresse = await base.prisma.address.create({
    data: { userId: u.id, libelle: 'Maison', quartier: 'Isoraka' },
  });
  return { id: u.id, entetes: enTeteBearer(s.jetonAcces), adresse: adresse.id };
}

/** Une commande de 2 robes (25 000 Ar) + 3 000 de livraison, sur un stock de `stock`. */
async function uneCommande(stock = 5) {
  const a = await acheteuse();
  const v = await base.prisma.user.create({ data: { email: unEmailNeuf('annv') } });
  const shop = await base.prisma.shop.create({
    data: {
      userId: v.id,
      name: 'Miora',
      slug: `ann-${crypto.randomUUID()}`,
      verificationStatus: 'verified',
      mobileMoneyMsisdn: '0340000001',
    },
  });
  await base.prisma.deliveryRate.create({
    data: { shopId: shop.id, zoneId: CENTRE, amount: 3_000 },
  });
  const art = await base.prisma.article.create({
    data: {
      shopId: shop.id,
      universeKey: 'mode',
      name: 'Robe wax',
      priceAriary: 25_000,
      status: 'online',
      publishedAt: new Date(),
    },
  });
  const variant = await base.prisma.variant.create({
    data: { articleId: art.id, stockQuantity: stock },
  });
  const r = await reservations.reserver(
    base.prisma,
    { userId: a.id },
    { variantId: variant.id, quantity: 2, origin: 'catalogue' },
  );
  const rep = await app.inject({
    method: 'POST',
    url: order.PATHS.commandes,
    headers: { ...a.entetes, 'idempotency-key': crypto.randomUUID() },
    payload: { shopId: shop.id, addressId: a.adresse },
  });
  expect(rep.statusCode).toBe(201);
  const sv = await ouvrirUneSession(base.prisma, v.id);
  return {
    a,
    vendeuse: v.id,
    boutique: enTeteBearer(sv.jetonAcces),
    variant,
    reservationId: r.reservation.id,
    commande: order.OrderSchema.parse(rep.json()),
  };
}

const annuler = (entetes: Record<string, string>, id: string, corps: object = {}) =>
  app.inject({
    method: 'POST',
    url: order.PATHS.annuler(id),
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
    payload: corps,
  });

/** Payer la commande de bout en bout (lien, Papi dit payé, relecture). */
async function payer(entetes: Record<string, string>, id: string, numero: string) {
  await app.inject({
    method: 'POST',
    url: payment.PATHS.paiement(id),
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
  });
  papi.payer(`JP-${numero}-1`);
  const v = await app.inject({ method: 'GET', url: payment.PATHS.paiement(id), headers: entetes });
  return payment.PaymentViewSchema.parse(v.json());
}

const variante = (id: string) => base.prisma.variant.findUniqueOrThrow({ where: { id } });

describe('F3.8 — avant le paiement (RA-1)', () => {
  it('annulée, le motif noté, les pièces rendues, la boutique prévenue', async () => {
    const x = await uneCommande();
    const rep = await annuler(x.a.entetes, x.commande.id, { reason: 'erreur_taille' });
    expect(rep.statusCode).toBe(200);
    const c = order.OrderSchema.parse(rep.json());
    expect(c.status).toBe('cancelled');
    expect(c.cancellation).toMatchObject({ by: 'buyer', reason: 'erreur_taille' });
    const r = await base.prisma.reservation.findUniqueOrThrow({ where: { id: x.reservationId } });
    expect(r.status).toBe('cancelled');
    expect((await variante(x.variant.id)).reservedQuantity).toBe(0);
    expect(
      await base.prisma.notification.count({
        where: { recipientId: x.vendeuse, type: 'commande.annulee' },
      }),
    ).toBe(1);
  });

  it('sans motif : permis (un motif obligatoire produit des motifs faux)', async () => {
    const x = await uneCommande();
    const c = (await annuler(x.a.entetes, x.commande.id)).json();
    expect(c.cancellation).toMatchObject({ by: 'buyer', reason: null });
  });

  it('paiement ouvert puis abandonné : la réservation suspendue est rendue quand même', async () => {
    const x = await uneCommande();
    await app.inject({
      method: 'POST',
      url: payment.PATHS.paiement(x.commande.id),
      headers: { ...x.a.entetes, 'idempotency-key': crypto.randomUUID() },
    });
    expect(
      (await base.prisma.reservation.findUniqueOrThrow({ where: { id: x.reservationId } }))
        .suspendedSince,
    ).not.toBeNull();
    expect((await annuler(x.a.entetes, x.commande.id)).json().status).toBe('cancelled');
    expect((await variante(x.variant.id)).reservedQuantity).toBe(0);
  });

  it('annulée puis payée quand même sur le lien encore ouvert : remboursement dû, rien vendu', async () => {
    const x = await uneCommande();
    await app.inject({
      method: 'POST',
      url: payment.PATHS.paiement(x.commande.id),
      headers: { ...x.a.entetes, 'idempotency-key': crypto.randomUUID() },
    });
    await annuler(x.a.entetes, x.commande.id);
    papi.payer(`JP-${x.commande.number}-1`);
    const v = (
      await app.inject({
        method: 'GET',
        url: payment.PATHS.paiement(x.commande.id),
        headers: x.a.entetes,
      })
    ).json();
    expect([v.status, v.orderStatus]).toEqual(['confirmed', 'cancelled']);
    expect(
      await base.prisma.ledgerEntry.count({
        where: { paymentId: v.paymentId, type: 'remboursement_du' },
      }),
    ).toBe(1);
    expect((await variante(x.variant.id)).stockQuantity).toBe(5);
  });

  it('la file est servie : la suivante obtient la pièce', async () => {
    const x = await uneCommande(2);
    const b = await acheteuse();
    const rb = await reservations.reserver(
      base.prisma,
      { userId: b.id },
      { variantId: x.variant.id, quantity: 1, origin: 'catalogue' },
    );
    expect(rb.issue).toBe('enFile');
    await annuler(x.a.entetes, x.commande.id);
    const r = await base.prisma.reservation.findUniqueOrThrow({ where: { id: rb.reservation.id } });
    expect(r.status).toBe('active');
  });
});

describe('F3.8 — après le paiement (RA-2)', () => {
  it('remboursée : la pièce revient en vente, le grand livre contre-passé, remboursement dû', async () => {
    const x = await uneCommande(5);
    const p = await payer(x.a.entetes, x.commande.id, x.commande.number);
    expect(p.orderStatus).toBe('paid');
    expect((await variante(x.variant.id)).stockQuantity).toBe(3);

    const c = (await annuler(x.a.entetes, x.commande.id, { reason: 'plus_besoin' })).json();
    expect(c.status).toBe('refunded');
    expect((await variante(x.variant.id)).stockQuantity).toBe(5);
    const mouvements = await base.prisma.stockMovement.findMany({
      where: { variantId: x.variant.id },
      select: { type: true, quantityDelta: true },
    });
    // Somme des mouvements = stock (F1.6) : vente −2, retour +2.
    expect(mouvements.map((m) => [m.type, m.quantityDelta]).sort()).toEqual([
      ['return_movement', 2],
      ['sale', -2],
    ]);

    const ecritures = await base.prisma.ledgerEntry.findMany({
      where: { paymentId: p.paymentId },
      select: { type: true, account: true, direction: true, amount: true },
    });
    const vu = ecritures.map((e) => `${e.type}:${e.account}:${e.direction}:${e.amount}`).sort();
    expect(vu).toEqual(
      [
        'encaissement:shop:credit:49000',
        'encaissement:jp_commission:credit:4000',
        'annulation:shop:debit:49000',
        'annulation:jp_commission:debit:4000',
        'remboursement_du:wallet:credit:53000',
      ].sort(),
    );
  });

  it('en préparation : annulable aussi', async () => {
    const x = await uneCommande();
    await payer(x.a.entetes, x.commande.id, x.commande.number);
    await base.prisma.salesOrder.update({
      where: { id: x.commande.id },
      data: { status: 'preparing' },
    });
    expect((await annuler(x.a.entetes, x.commande.id)).json().status).toBe('refunded');
  });
});

describe('F3.8 — refus et rejeu (RA-3, RA-4)', () => {
  it('expédiée : COMMANDE_EXPEDIEE, rien ne bouge', async () => {
    const x = await uneCommande();
    await base.prisma.salesOrder.update({
      where: { id: x.commande.id },
      data: { status: 'shipped' },
    });
    const rep = await annuler(x.a.entetes, x.commande.id);
    expect([rep.statusCode, rep.json().code]).toEqual([409, 'COMMANDE_EXPEDIEE']);
  });

  it('rejouée : la même commande, une seule contre-passation', async () => {
    const x = await uneCommande();
    const p = await payer(x.a.entetes, x.commande.id, x.commande.number);
    await annuler(x.a.entetes, x.commande.id);
    const deux = await annuler(x.a.entetes, x.commande.id);
    expect([deux.statusCode, deux.json().status]).toEqual([200, 'refunded']);
    expect(
      await base.prisma.ledgerEntry.count({
        where: { paymentId: p.paymentId, type: 'remboursement_du' },
      }),
    ).toBe(1);
  });

  it('la commande d’une autre : 404 ; motif inconnu : 400 ; sans clé : refusé', async () => {
    const x = await uneCommande();
    const autre = await acheteuse();
    expect((await annuler(autre.entetes, x.commande.id)).statusCode).toBe(404);
    expect((await annuler(x.a.entetes, x.commande.id, { reason: 'caprice' })).statusCode).toBe(400);
    const sansCle = await app.inject({
      method: 'POST',
      url: order.PATHS.annuler(x.commande.id),
      headers: x.a.entetes,
      payload: {},
    });
    expect(sansCle.statusCode).toBe(400);
  });

  it('deux annulations simultanées : une seule contre-passation', async () => {
    const x = await uneCommande();
    const p = await payer(x.a.entetes, x.commande.id, x.commande.number);
    const r = await Promise.all([
      annuler(x.a.entetes, x.commande.id),
      annuler(x.a.entetes, x.commande.id),
    ]);
    expect(r.map((z) => z.json().status)).toEqual(['refunded', 'refunded']);
    expect((await variante(x.variant.id)).stockQuantity).toBe(5);
    expect(
      await base.prisma.ledgerEntry.count({
        where: { paymentId: p.paymentId, type: 'annulation' },
      }),
    ).toBe(2);
  });
});

const annulerBoutique = (entetes: Record<string, string>, id: string, corps: object) =>
  app.inject({
    method: 'POST',
    url: order.PATHS.boutiqueAnnuler(id),
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
    payload: corps,
  });

describe('F3.9 — la boutique annule', () => {
  it('RB-1, RB-2 — payée : remboursée, motif et note gardés, pièces en vente, acheteuse prévenue', async () => {
    const x = await uneCommande(5);
    const p = await payer(x.a.entetes, x.commande.id, x.commande.number);
    const rep = await annulerBoutique(x.boutique, x.commande.id, {
      reason: 'autre',
      note: 'Tache sur le tissu',
    });
    expect(rep.statusCode).toBe(200);
    const c = order.OrderSchema.parse(rep.json());
    expect(c.status).toBe('refunded');
    expect(c.cancellation).toMatchObject({ by: 'shop', reason: 'autre' });
    const o = await base.prisma.salesOrder.findUniqueOrThrow({ where: { id: x.commande.id } });
    expect(o.cancelNote).toBe('Tache sur le tissu');
    expect((await variante(x.variant.id)).stockQuantity).toBe(5);
    expect(
      await base.prisma.ledgerEntry.count({
        where: { paymentId: p.paymentId, type: 'remboursement_du', amount: 53_000 },
      }),
    ).toBe(1);
    expect(
      await base.prisma.notification.count({
        where: { recipientId: x.a.id, type: 'commande.annulee' },
      }),
    ).toBe(1);
  });

  it('RB-3 — motif obligatoire ; « Autre » sans texte : 400', async () => {
    const x = await uneCommande();
    await payer(x.a.entetes, x.commande.id, x.commande.number);
    expect((await annulerBoutique(x.boutique, x.commande.id, {})).statusCode).toBe(400);
    const r = await annulerBoutique(x.boutique, x.commande.id, { reason: 'autre' });
    expect([r.statusCode, r.json().champs?.note]).toEqual([400, 'Précisez le motif.']);
  });

  it('RB-4 — jamais payée : invisible (404) ; d’une autre boutique : 404 ; expédiée : refus', async () => {
    const x = await uneCommande();
    expect(
      (await annulerBoutique(x.boutique, x.commande.id, { reason: 'stock_epuise' })).statusCode,
    ).toBe(404);
    const y = await uneCommande();
    await payer(y.a.entetes, y.commande.id, y.commande.number);
    expect(
      (await annulerBoutique(x.boutique, y.commande.id, { reason: 'stock_epuise' })).statusCode,
    ).toBe(404);
    await base.prisma.salesOrder.update({
      where: { id: y.commande.id },
      data: { status: 'shipped' },
    });
    const r = await annulerBoutique(y.boutique, y.commande.id, { reason: 'stock_epuise' });
    expect([r.statusCode, r.json().code]).toEqual([409, 'COMMANDE_EXPEDIEE']);
  });

  it('RB-5 — la liste : payées seulement, et ses annulations des 30 jours', async () => {
    const x = await uneCommande();
    await payer(x.a.entetes, x.commande.id, x.commande.number);
    let liste = order.ShopOrderListSchema.parse(
      (await app.inject({ method: 'GET', url: order.PATHS.boutique, headers: x.boutique })).json(),
    );
    expect(liste.items.map((c) => c.id)).toEqual([x.commande.id]);
    expect([liste.orders30d, liste.cancelledByShop30d]).toEqual([1, 0]);
    await annulerBoutique(x.boutique, x.commande.id, { reason: 'erreur_prix' });
    liste = order.ShopOrderListSchema.parse(
      (await app.inject({ method: 'GET', url: order.PATHS.boutique, headers: x.boutique })).json(),
    );
    expect([liste.orders30d, liste.cancelledByShop30d]).toEqual([1, 1]);
    const une = await app.inject({
      method: 'GET',
      url: order.PATHS.boutiqueCommande(x.commande.id),
      headers: x.boutique,
    });
    expect(une.json().cancellation).toMatchObject({ by: 'shop', reason: 'erreur_prix' });
  });

  it('sans boutique : BOUTIQUE_ABSENTE', async () => {
    const a = await acheteuse();
    const r = await app.inject({ method: 'GET', url: order.PATHS.boutique, headers: a.entetes });
    expect([r.statusCode, r.json().code]).toEqual([403, 'BOUTIQUE_ABSENTE']);
  });
});
