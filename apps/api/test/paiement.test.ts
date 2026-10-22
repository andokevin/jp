/** F4.1 — paiement par Papi, compte unique (v1). Spec : docs/specs/F4.1-paiement.md §6 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { order, payment, shipping } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { ErreurMetier } from '../src/plateforme/erreurs.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCommande } from '../src/modules/commande/routes.js';
import * as paiements from '../src/modules/paiement/paiements.js';
import { enregistrerRoutesPaiement } from '../src/modules/paiement/routes.js';
import {
  PrestataireIndisponible,
  type DemandeLien,
  type EtatLien,
  type Lien,
  type PrestatairePaiement,
} from '../src/modules/paiement/prestataire.js';
import { reservations } from '../src/modules/stock/index.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

/** Un faux Papi : les liens en mémoire, l'issue posée par le test. */
class FauxPapi implements PrestatairePaiement {
  readonly liens = new Map<string, { lien: Lien; montant: number; etat: EtatLien }>();
  panne = false;
  creations = 0;

  async creerLien(d: DemandeLien): Promise<Lien> {
    if (this.panne) throw new PrestataireIndisponible(503);
    this.creations += 1;
    const deja = this.liens.get(d.reference);
    if (deja) return deja.lien;
    const lien = {
      url: `https://payment-form.papi.mg/jp/payments/${d.reference}`,
      jetonNotification: `jeton-${d.reference}`,
      expireLe: new Date(Date.now() + 3_600_000),
    };
    this.liens.set(d.reference, {
      lien,
      montant: d.montant,
      etat: {
        lien: 'ACTIVE',
        tentative: null,
        methode: null,
        montant: d.montant,
        referencePrestataire: null,
        jetonNotification: lien.jetonNotification,
        message: null,
      },
    });
    return lien;
  }

  async relire(reference: string): Promise<EtatLien | null> {
    if (this.panne) throw new PrestataireIndisponible(503);
    return this.liens.get(reference)?.etat ?? null;
  }

  poser(reference: string, etat: Partial<EtatLien>) {
    const l = this.liens.get(reference);
    if (!l) throw new Error(`aucun lien ${reference}`);
    l.etat = { ...l.etat, ...etat };
  }

  payer(reference: string, montant?: number) {
    const l = this.liens.get(reference)!;
    this.poser(reference, {
      lien: 'PAID',
      tentative: 'SUCCESS',
      methode: 'MVOLA',
      montant: montant ?? l.montant,
      referencePrestataire: crypto.randomUUID(),
    });
  }
}

const papi = new FauxPapi();
const DEPS: paiements.DependancesPaiement = {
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
  const u = await base.prisma.user.create({
    data: { email: unEmailNeuf('pay'), firstName: 'Hanta' },
  });
  const s = await ouvrirUneSession(base.prisma, u.id);
  const adresse = await base.prisma.address.create({
    data: { userId: u.id, libelle: 'Maison', quartier: 'Isoraka' },
  });
  return { id: u.id, entetes: enTeteBearer(s.jetonAcces), adresse: adresse.id };
}

/** Une boutique qui encaisse, 3 000 Ar de livraison, une robe à 25 000 Ar. */
async function boutique(stock = 5) {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('payv') } });
  const shop = await base.prisma.shop.create({
    data: {
      userId: u.id,
      name: 'Miora',
      slug: `pay-${crypto.randomUUID()}`,
      verificationStatus: 'verified',
      mobileMoneyMsisdn: '0340000001',
    },
  });
  await base.prisma.deliveryRate.create({
    data: { shopId: shop.id, zoneId: CENTRE, amount: 3_000 },
  });
  const a = await base.prisma.article.create({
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
    data: { articleId: a.id, stockQuantity: stock },
  });
  return { shop, variant, vendeuse: u.id };
}

/** Une commande en attente de paiement : 2 robes, 53 000 Ar. */
async function uneCommande(quantite = 2, stock = 5) {
  const a = await acheteuse();
  const b = await boutique(stock);
  const r = await reservations.reserver(
    base.prisma,
    { userId: a.id },
    { variantId: b.variant.id, quantity: quantite, origin: 'catalogue' },
  );
  const rep = await app.inject({
    method: 'POST',
    url: order.PATHS.commandes,
    headers: { ...a.entetes, 'idempotency-key': crypto.randomUUID() },
    payload: { shopId: b.shop.id, addressId: a.adresse },
  });
  expect(rep.statusCode).toBe(201);
  return { a, b, reservationId: r.reservation.id, commande: order.OrderSchema.parse(rep.json()) };
}

const payer = (entetes: Record<string, string>, orderId: string) =>
  app.inject({
    method: 'POST',
    url: payment.PATHS.paiement(orderId),
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
  });

const relire = (entetes: Record<string, string>, orderId: string) =>
  app.inject({ method: 'GET', url: payment.PATHS.paiement(orderId), headers: entetes });

const notifier = (corps: object) =>
  app.inject({ method: 'POST', url: payment.PATHS.notificationPapi, payload: corps });

const reference = (numero: string, n = 1) => `JP-${numero}-${n}`;

const reservation = (id: string) => base.prisma.reservation.findUniqueOrThrow({ where: { id } });

describe('F4.1 — démarrer', () => {
  it('RP-1, RP-2 — un lien Papi, la réservation suspendue, la tentative en attente', async () => {
    const { a, commande, reservationId } = await uneCommande();
    const rep = await payer(a.entetes, commande.id);
    expect(rep.statusCode).toBe(200);
    const v = payment.PaymentViewSchema.parse(rep.json());
    expect(v).toMatchObject({
      status: 'awaiting_operator',
      orderStatus: 'awaiting_payment',
      amountAriary: 53_000,
      method: null,
    });
    expect(v.paymentUrl).toContain(reference(commande.number));
    expect((await reservation(reservationId)).suspendedSince).not.toBeNull();
    const t = await base.prisma.payment.findUniqueOrThrow({ where: { id: v.paymentId } });
    expect(t).toMatchObject({
      beneficiaryType: 'jp',
      provider: 'papi',
      merchantReference: reference(commande.number),
    });
    // D3 — l'empreinte du jeton, jamais le jeton.
    expect(t.notificationTokenHash).not.toContain('jeton');
  });

  it('RP-3 — deux appuis, deux clés : un seul lien, une seule tentative', async () => {
    const { a, commande } = await uneCommande();
    const avant = papi.creations;
    const [r1, r2] = [await payer(a.entetes, commande.id), await payer(a.entetes, commande.id)];
    expect(r1.json().paymentId).toBe(r2.json().paymentId);
    expect(r1.json().paymentUrl).toBe(r2.json().paymentUrl);
    expect(papi.creations - avant).toBe(1);
    expect(await base.prisma.payment.count({ where: { orderId: commande.id } })).toBe(1);
  });

  it('RP-1 — la commande d’une autre : 404 ; annulée : COMMANDE_NON_PAYABLE', async () => {
    const { commande } = await uneCommande();
    const autre = await acheteuse();
    expect((await payer(autre.entetes, commande.id)).statusCode).toBe(404);
    const x = await uneCommande();
    await base.prisma.salesOrder.update({
      where: { id: x.commande.id },
      data: { status: 'cancelled' },
    });
    const rep = await payer(x.a.entetes, x.commande.id);
    expect([rep.statusCode, rep.json().code]).toEqual([409, 'COMMANDE_NON_PAYABLE']);
  });

  it('RP-2 — une réservation échue avant de payer : RESERVATION_EXPIREE, rien de créé', async () => {
    const { a, commande } = await uneCommande();
    await reservations.expirerEchues(base.prisma, new Date(Date.now() + 1801_000));
    const rep = await payer(a.entetes, commande.id);
    expect([rep.statusCode, rep.json().code]).toEqual([409, 'RESERVATION_EXPIREE']);
    expect(await base.prisma.payment.count({ where: { orderId: commande.id } })).toBe(0);
  });

  it('RP-4 — Papi en panne : 503, tentative échouée, le minuteur repart', async () => {
    const { a, commande, reservationId } = await uneCommande();
    papi.panne = true;
    try {
      const rep = await payer(a.entetes, commande.id);
      expect([rep.statusCode, rep.json().code]).toEqual([503, 'PAIEMENT_INDISPONIBLE']);
    } finally {
      papi.panne = false;
    }
    expect((await reservation(reservationId)).suspendedSince).toBeNull();
    const [t] = await base.prisma.payment.findMany({ where: { orderId: commande.id } });
    expect(t?.status).toBe('failed');
    // Le suivant crée une nouvelle tentative, référence « -2 ».
    const v = (await payer(a.entetes, commande.id)).json();
    expect(v.paymentUrl).toContain(reference(commande.number, 2));
  });

  it('D1 — sans configuration Papi : PAIEMENT_INDISPONIBLE', async () => {
    const { a, commande } = await uneCommande();
    await expect(paiements.demarrer(base.prisma, null, a.id, commande.id)).rejects.toMatchObject({
      code: 'PAIEMENT_INDISPONIBLE',
    } satisfies Partial<ErreurMetier>);
  });
});

describe('F4.1 — la notification (RP-6) et la relecture (D3)', () => {
  it('jeton faux ou référence inconnue : 403 ; corps vide : 400 — rien ne bouge', async () => {
    const { a, commande } = await uneCommande();
    await payer(a.entetes, commande.id);
    const ref = reference(commande.number);
    papi.payer(ref);
    const faux = await notifier({ merchantPaymentReference: ref, notificationToken: 'pas-le-bon' });
    expect([faux.statusCode, faux.json().code]).toEqual([403, 'NOTIFICATION_REFUSEE']);
    const inconnue = await notifier({
      merchantPaymentReference: 'JP-0-0',
      notificationToken: 'x',
    });
    // La même réponse qu'un jeton faux : rien ne dit qu'une référence existe.
    expect([inconnue.statusCode, inconnue.json().code]).toEqual([403, 'NOTIFICATION_REFUSEE']);
    expect((await notifier({})).statusCode).toBe(400);
    const o = await base.prisma.salesOrder.findUniqueOrThrow({ where: { id: commande.id } });
    expect(o.status).toBe('awaiting_payment');
  });

  it('RP-5 — payé : commande payée, réservation consommée, stock baissé, grand livre, notifications', async () => {
    const { a, b, commande, reservationId } = await uneCommande(2, 5);
    await payer(a.entetes, commande.id);
    const ref = reference(commande.number);
    papi.payer(ref);
    const rep = await notifier({
      merchantPaymentReference: ref,
      notificationToken: `jeton-${ref}`,
    });
    expect(rep.statusCode).toBe(200);

    const v = payment.PaymentViewSchema.parse((await relire(a.entetes, commande.id)).json());
    expect(v).toMatchObject({
      status: 'confirmed',
      orderStatus: 'paid',
      method: 'mvola',
      paymentUrl: null,
    });
    expect((await reservation(reservationId)).status).toBe('consumed');
    const variante = await base.prisma.variant.findUniqueOrThrow({ where: { id: b.variant.id } });
    expect([variante.stockQuantity, variante.reservedQuantity]).toEqual([3, 0]);

    // 50 000 de marchandise à 80 ‰ : 4 000 de commission ; 49 000 dus à la boutique.
    const ecritures = await base.prisma.ledgerEntry.findMany({
      where: { paymentId: v.paymentId },
      orderBy: { account: 'asc' },
    });
    expect(ecritures.map((e) => [e.account, e.amount, e.direction, e.holderId])).toEqual([
      ['shop', 49_000, 'credit', b.shop.id],
      ['jp_commission', 4_000, 'credit', null],
    ]);
    const types = await base.prisma.notification.findMany({
      where: { recipientId: { in: [a.id, b.vendeuse] }, type: { startsWith: 'commande.' } },
      select: { type: true },
    });
    expect(types.map((n) => n.type).sort()).toEqual(['commande.payee', 'commande.recue']);

    // Rejouée : rien de plus.
    await notifier({ merchantPaymentReference: ref, notificationToken: `jeton-${ref}` });
    expect(await base.prisma.ledgerEntry.count({ where: { paymentId: v.paymentId } })).toBe(2);
  });

  it('D3 — la notification perdue : la relecture (GET) confirme seule', async () => {
    const { a, commande } = await uneCommande();
    await payer(a.entetes, commande.id);
    papi.payer(reference(commande.number));
    const v = (await relire(a.entetes, commande.id)).json();
    expect([v.status, v.orderStatus]).toEqual(['confirmed', 'paid']);
  });

  it('D3 — un montant payé différent du dû : jamais confirmé', async () => {
    const { a, commande } = await uneCommande();
    await payer(a.entetes, commande.id);
    papi.payer(reference(commande.number), 300);
    const v = (await relire(a.entetes, commande.id)).json();
    expect([v.status, v.orderStatus]).toEqual(['failed', 'awaiting_payment']);
  });

  it('refus sur un lien encore actif : le motif est rendu, le lien reste ouvert', async () => {
    const { a, commande } = await uneCommande();
    await payer(a.entetes, commande.id);
    papi.poser(reference(commande.number), { tentative: 'FAILED', message: 'Solde insuffisant' });
    const v = (await relire(a.entetes, commande.id)).json();
    expect(v).toMatchObject({ status: 'awaiting_operator', message: 'Solde insuffisant' });
    expect(v.paymentUrl).not.toBeNull();
  });

  it('lien expiré : tentative expirée, minuteur repris ; payer à nouveau crée « -2 »', async () => {
    const { a, commande, reservationId } = await uneCommande();
    await payer(a.entetes, commande.id);
    papi.poser(reference(commande.number), { lien: 'EXPIRED' });
    const v = (await relire(a.entetes, commande.id)).json();
    expect([v.status, v.paymentUrl]).toEqual(['expired', null]);
    expect((await reservation(reservationId)).suspendedSince).toBeNull();
    const n = (await payer(a.entetes, commande.id)).json();
    expect(n.paymentUrl).toContain(reference(commande.number, 2));
  });
});

describe('F4.1 — D5 : payé après l’expiration de la réservation', () => {
  const auDela = () => new Date(Date.now() + 3901_000);

  it('le disponible couvre encore : la vente passe sur le stock', async () => {
    const { a, b, commande } = await uneCommande(1, 1);
    await payer(a.entetes, commande.id);
    await reservations.expirerEchues(base.prisma, auDela());
    papi.payer(reference(commande.number));
    const v = (await relire(a.entetes, commande.id)).json();
    expect([v.status, v.orderStatus]).toEqual(['confirmed', 'paid']);
    const variante = await base.prisma.variant.findUniqueOrThrow({ where: { id: b.variant.id } });
    expect(variante.stockQuantity).toBe(0);
  });

  it('plus rien : commande annulée, remboursement dû au grand livre, acheteuse prévenue', async () => {
    const { a, b, commande } = await uneCommande(1, 1);
    await payer(a.entetes, commande.id);
    await reservations.expirerEchues(base.prisma, auDela());
    const autre = await acheteuse();
    await reservations.reserver(
      base.prisma,
      { userId: autre.id },
      { variantId: b.variant.id, quantity: 1, origin: 'catalogue' },
    );
    papi.payer(reference(commande.number));
    const v = (await relire(a.entetes, commande.id)).json();
    expect([v.status, v.orderStatus]).toEqual(['confirmed', 'cancelled']);
    const [du] = await base.prisma.ledgerEntry.findMany({ where: { paymentId: v.paymentId } });
    expect(du).toMatchObject({ type: 'remboursement_du', account: 'wallet', amount: 28_000 });
    const variante = await base.prisma.variant.findUniqueOrThrow({ where: { id: b.variant.id } });
    expect([variante.stockQuantity, variante.reservedQuantity]).toEqual([1, 1]);
    expect(
      await base.prisma.notification.count({
        where: { recipientId: a.id, type: 'commande.remboursement_du' },
      }),
    ).toBe(1);
  });
});

// ── F4.10 — le rattrapage (docs/specs/F4.10-rattrapage-paiements.md) ──────────

describe('F4.10 — le filet de fond (RB10)', () => {
  const dans = (minutes: number) => new Date(Date.now() + minutes * 60_000);
  const tentative = (orderId: string) =>
    base.prisma.payment.findFirstOrThrow({
      where: { orderId },
      orderBy: { createdAt: 'desc' },
      select: { status: true, failureReason: true, order: { select: { status: true } } },
    });

  it('notification perdue : la tentative récente est laissée, la suivante relue et confirmée', async () => {
    const { a, commande } = await uneCommande();
    await payer(a.entetes, commande.id);
    papi.payer(reference(commande.number));
    // Moins de 2 minutes : laissée à la notification et à l'acheteuse.
    await paiements.rattraper(base.prisma, DEPS, new Date());
    expect((await tentative(commande.id)).status).toBe('awaiting_operator');
    const bilan = await paiements.rattraper(base.prisma, DEPS, dans(3));
    expect(bilan.interrompu).toBe(false);
    const t = await tentative(commande.id);
    expect([t.status, t.order.status]).toEqual(['confirmed', 'paid']);
  });

  it('lien jamais créé (processus tombé) : échouée après 10 minutes, le minuteur repart', async () => {
    const { a, commande } = await uneCommande();
    await payer(a.entetes, commande.id);
    // La coupure : la tentative existe, mais ni lien ni référence connue de Papi.
    await base.prisma.payment.updateMany({
      where: { orderId: commande.id },
      data: {
        status: 'initiated',
        linkUrl: null,
        linkExpiresAt: null,
        notificationTokenHash: null,
        merchantReference: `JP-${commande.number}-coupee`,
      },
    });
    await paiements.rattraper(base.prisma, DEPS, dans(5));
    expect((await tentative(commande.id)).status).toBe('initiated');
    const bilan = await paiements.rattraper(base.prisma, DEPS, dans(11));
    expect(bilan.abandonnees).toBeGreaterThanOrEqual(1);
    expect(await tentative(commande.id)).toMatchObject({
      status: 'failed',
      failureReason: 'lien jamais créé',
    });
    const suspendues = await base.prisma.reservation.count({
      where: { userId: a.id, suspendedSince: { not: null } },
    });
    expect(suspendues).toBe(0);
    // L'acheteuse repaie : une nouvelle tentative, un nouveau lien.
    const r = await payer(a.entetes, commande.id);
    expect(r.json().paymentUrl).toContain(reference(commande.number, 2));
  });

  it('Papi muet : le passage s’arrête sans rien écrire', async () => {
    const { a, commande } = await uneCommande();
    await payer(a.entetes, commande.id);
    papi.panne = true;
    try {
      const bilan = await paiements.rattraper(base.prisma, DEPS, dans(3));
      expect(bilan.interrompu).toBe(true);
    } finally {
      papi.panne = false;
    }
    expect((await tentative(commande.id)).status).toBe('awaiting_operator');
  });
});
