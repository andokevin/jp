/**
 * Lot P — C4M, second moyen d'encaissement (MVola dans l'application), à côté
 * de Papi. La relecture fait foi ; le webhook est signé ; la confirmation
 * tardive est rattrapée.
 */
import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { order, payment, shipping } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { configC4M } from '../src/plateforme/config.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCommande } from '../src/modules/commande/routes.js';
import * as paiements from '../src/modules/paiement/paiements.js';
import { enregistrerRoutesPaiement } from '../src/modules/paiement/routes.js';
import {
  clientC4M,
  DemandeRefuseeC4M,
  etatDepuisC4M,
  verifierSignature,
  type ClientC4M,
  type DemandeC4M,
  type PaiementC4M,
} from '../src/modules/paiement/c4m.js';
import {
  PrestataireIndisponible,
  type EtatLien,
  type Lien,
  type PrestatairePaiement,
} from '../src/modules/paiement/prestataire.js';
import { reservations } from '../src/modules/stock/index.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

const SECRET = 'whsec_test_secret';

/** Un faux C4M : les paiements en mémoire, l'issue posée par le test. */
class FauxC4M implements ClientC4M {
  readonly paiements = new Map<string, PaiementC4M>();
  readonly parReference = new Map<string, string>();
  readonly demandes: DemandeC4M[] = [];
  panne = false;
  refus: string | null = null;

  async creer(d: DemandeC4M): Promise<PaiementC4M> {
    if (this.panne) throw new PrestataireIndisponible(503);
    if (this.refus) throw new DemandeRefuseeC4M(this.refus);
    this.demandes.push(d);
    const deja = this.parReference.get(d.reference);
    if (deja) return this.paiements.get(deja)!;
    const id = `XP-${crypto.randomUUID().replace(/-/g, '').slice(0, 20).toUpperCase()}`;
    const p: PaiementC4M = {
      id,
      status: 'pending',
      method: 'mvola',
      amount_mga: d.montant,
      failure_reason: null,
      expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
      next_action: { type: 'mvola_confirm_on_phone' },
    };
    this.paiements.set(id, p);
    this.parReference.set(d.reference, id);
    return p;
  }

  async relire(id: string): Promise<PaiementC4M | null> {
    if (this.panne) throw new PrestataireIndisponible(503);
    return this.paiements.get(id) ?? null;
  }

  poser(id: string, x: Partial<PaiementC4M>) {
    this.paiements.set(id, { ...this.paiements.get(id)!, ...x });
  }
}

/** Papi, présent mais jamais appelé ici sauf pour le conflit de prestataires. */
const papiInerte: PrestatairePaiement = {
  creerLien: async (d): Promise<Lien> => ({
    url: `https://papi.test/${d.reference}`,
    jetonNotification: 'j',
    expireLe: new Date(Date.now() + 3_600_000),
  }),
  relire: async (): Promise<EtatLien | null> => null,
};

const c4m = new FauxC4M();
const DEPS_C4M: paiements.DependancesC4M = { client: c4m, secretWebhook: SECRET };

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => {
      enregistrerRoutesCommande(f, db, stockageMemoire('https://m.test'), new Limiteur());
      enregistrerRoutesPaiement(
        f,
        db,
        {
          prestataire: papiInerte,
          urlNotification: 'https://api.jp.test',
          urlRetour: 'https://jp.test/r',
          modeTest: false,
        },
        new Limiteur(),
        DEPS_C4M,
      );
    },
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const CENTRE = shipping.ZONES_LIVRAISON[0].id;

/** Une commande en attente de paiement : 2 robes à 25 000 Ar + 3 000 Ar de livraison. */
async function uneCommande() {
  const u = await base.prisma.user.create({
    data: { email: unEmailNeuf('c4m'), firstName: 'Hanta' },
  });
  const s = await ouvrirUneSession(base.prisma, u.id);
  const adresse = await base.prisma.address.create({
    data: { userId: u.id, libelle: 'Maison', quartier: 'Isoraka' },
  });
  const v = await base.prisma.user.create({ data: { email: unEmailNeuf('c4mv') } });
  const shop = await base.prisma.shop.create({
    data: {
      userId: v.id,
      name: 'Miora',
      slug: `c4m-${crypto.randomUUID()}`,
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
    data: { articleId: a.id, stockQuantity: 5 },
  });
  const r = await reservations.reserver(
    base.prisma,
    { userId: u.id },
    { variantId: variant.id, quantity: 2, origin: 'catalogue' },
  );
  const entetes = enTeteBearer(s.jetonAcces);
  const rep = await app.inject({
    method: 'POST',
    url: order.PATHS.commandes,
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
    payload: { shopId: shop.id, addressId: adresse.id },
  });
  expect(rep.statusCode).toBe(201);
  return {
    entetes,
    shopId: shop.id,
    reservationId: r.reservation.id,
    commande: order.OrderSchema.parse(rep.json()),
  };
}

const payer = (entetes: Record<string, string>, orderId: string, corps?: object) =>
  app.inject({
    method: 'POST',
    url: payment.PATHS.paiement(orderId),
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
    ...(corps ? { payload: corps } : {}),
  });

const MVOLA = { provider: 'c4m', phone: '034 12 345 67' };

const lire = async (entetes: Record<string, string>, orderId: string) =>
  payment.PaymentViewSchema.parse(
    (
      await app.inject({ method: 'GET', url: payment.PATHS.paiement(orderId), headers: entetes })
    ).json(),
  );

function webhook(corps: object, t = Math.floor(Date.now() / 1000), secret = SECRET) {
  const brut = JSON.stringify(corps);
  const v1 = createHmac('sha256', secret).update(`${t}.${brut}`).digest('hex');
  return app.inject({
    method: 'POST',
    url: payment.PATHS.webhookC4M,
    headers: { 'content-type': 'application/json', 'c4m-signature': `t=${t},v1=${v1}` },
    payload: brut,
  });
}

const evenement = (id: string) => ({
  id: 'evt_1',
  type: 'payment.succeeded',
  created: 1,
  data: { id, object: 'payment', status: 'paid' },
});

describe('Lot P — les moyens proposés', () => {
  it('Papi et MVola par C4M, quand les deux sont configurés', async () => {
    const { entetes } = await uneCommande();
    const r = await app.inject({ method: 'GET', url: payment.PATHS.moyens, headers: entetes });
    expect(payment.PaymentOptionsSchema.parse(r.json())).toEqual({ papi: true, c4mMvola: true });
  });
});

describe('Lot P — payer par MVola (C4M)', () => {
  it('la demande part au numéro normalisé, la réservation est suspendue, l’écran attend le téléphone', async () => {
    const { entetes, commande, reservationId } = await uneCommande();
    const r = await payer(entetes, commande.id, MVOLA);
    expect(r.statusCode).toBe(200);
    const v = payment.PaymentViewSchema.parse(r.json());
    expect(v).toMatchObject({
      provider: 'c4m',
      nextAction: 'confirm_on_phone',
      paymentUrl: null,
      status: 'awaiting_operator',
      amountAriary: 53_000,
    });
    const d = c4m.demandes.at(-1)!;
    expect(d).toMatchObject({ telephone: '0341234567', montant: 53_000, nom: 'Hanta' });
    expect(d.reference).toBe(`JP-${commande.number}-1`);
    const t = await base.prisma.payment.findUniqueOrThrow({ where: { id: v.paymentId } });
    expect(t.provider).toBe('c4m');
    expect(t.providerPaymentId).toMatch(/^XP-/);
    const resa = await base.prisma.reservation.findUniqueOrThrow({ where: { id: reservationId } });
    expect(resa.suspendedSince).not.toBeNull();

    // Deux appuis : une seule demande.
    const avant = c4m.demandes.length;
    expect((await payer(entetes, commande.id, MVOLA)).json().paymentId).toBe(v.paymentId);
    expect(c4m.demandes.length).toBe(avant);
  });

  it('Papi pendant qu’une demande MVola vit : refusé (pas de double débit)', async () => {
    const { entetes, commande } = await uneCommande();
    await payer(entetes, commande.id, MVOLA);
    const r = await payer(entetes, commande.id);
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('PAIEMENT_EN_COURS');
  });

  it('un numéro qui n’est pas MVola : 400 ; MVola refuse : 409, rien de débité, le minuteur repart', async () => {
    const { entetes, commande, reservationId } = await uneCommande();
    expect(
      (await payer(entetes, commande.id, { provider: 'c4m', phone: '0321234567' })).statusCode,
    ).toBe(400);
    c4m.refus = 'VALIDATION_ERROR';
    try {
      const r = await payer(entetes, commande.id, MVOLA);
      expect(r.json().code).toBe('NUMERO_MVOLA_REFUSE');
    } finally {
      c4m.refus = null;
    }
    const resa = await base.prisma.reservation.findUniqueOrThrow({ where: { id: reservationId } });
    expect(resa.suspendedSince).toBeNull();
    // On peut repayer : une nouvelle tentative.
    expect((await payer(entetes, commande.id, MVOLA)).statusCode).toBe(200);
  });

  it('C4M en panne : 503, la tentative échoue, le minuteur repart', async () => {
    const { entetes, commande } = await uneCommande();
    c4m.panne = true;
    try {
      expect((await payer(entetes, commande.id, MVOLA)).statusCode).toBe(503);
    } finally {
      c4m.panne = false;
    }
    expect(
      await base.prisma.payment.count({ where: { orderId: commande.id, status: 'failed' } }),
    ).toBe(1);
  });
});

describe('Lot P — le webhook signé', () => {
  it('payé chez C4M + webhook signé : la commande est payée, le grand livre crédité', async () => {
    const { entetes, commande, shopId } = await uneCommande();
    const v = payment.PaymentViewSchema.parse((await payer(entetes, commande.id, MVOLA)).json());
    const t = await base.prisma.payment.findUniqueOrThrow({ where: { id: v.paymentId } });
    c4m.poser(t.providerPaymentId!, { status: 'paid' });

    const r = await webhook(evenement(t.providerPaymentId!));
    expect(r.statusCode).toBe(200);
    const apres = await lire(entetes, commande.id);
    expect(apres).toMatchObject({ status: 'confirmed', orderStatus: 'paid', method: 'mvola' });
    expect(
      await base.prisma.ledgerEntry.count({
        where: { paymentId: t.id, type: 'encaissement', account: 'shop', holderId: shopId },
      }),
    ).toBe(1);
    // Rejoué : rien de plus.
    expect((await webhook(evenement(t.providerPaymentId!))).statusCode).toBe(200);
    expect(await base.prisma.ledgerEntry.count({ where: { paymentId: t.id } })).toBe(2);
  });

  it('signature fausse, horodatage trop vieux : 403 ; paiement inconnu : 200, ignoré', async () => {
    expect(
      (await webhook(evenement('XP-00000000000000000000'), undefined, 'whsec_autre')).statusCode,
    ).toBe(403);
    const vieux = Math.floor(Date.now() / 1000) - 600;
    expect((await webhook(evenement('XP-00000000000000000000'), vieux)).statusCode).toBe(403);
    expect((await webhook(evenement('XP-00000000000000000000'))).statusCode).toBe(200);
  });

  it('le corps ne décide pas : un webhook « payé » sur un paiement encore en attente ne paie rien', async () => {
    const { entetes, commande } = await uneCommande();
    const v = payment.PaymentViewSchema.parse((await payer(entetes, commande.id, MVOLA)).json());
    const t = await base.prisma.payment.findUniqueOrThrow({ where: { id: v.paymentId } });
    await webhook(evenement(t.providerPaymentId!));
    expect((await lire(entetes, commande.id)).orderStatus).toBe('awaiting_payment');
  });
});

describe('Lot P — refus, expiration, confirmation tardive', () => {
  it('refusé chez C4M : relu, la tentative expire avec le motif, on peut repayer', async () => {
    const { entetes, commande } = await uneCommande();
    const v = payment.PaymentViewSchema.parse((await payer(entetes, commande.id, MVOLA)).json());
    const t = await base.prisma.payment.findUniqueOrThrow({ where: { id: v.paymentId } });
    c4m.poser(t.providerPaymentId!, { status: 'failed', failure_reason: 'Solde insuffisant' });
    const apres = await lire(entetes, commande.id);
    expect(apres).toMatchObject({
      status: 'expired',
      message: 'Solde insuffisant',
      nextAction: null,
    });
    const nouvelle = payment.PaymentViewSchema.parse(
      (await payer(entetes, commande.id, MVOLA)).json(),
    );
    expect(nouvelle.paymentId).not.toBe(v.paymentId);
  });

  it('confirmée au dernier moment après expiration : le rattrapage la voit, la commande est payée', async () => {
    const { entetes, commande } = await uneCommande();
    const v = payment.PaymentViewSchema.parse((await payer(entetes, commande.id, MVOLA)).json());
    const t = await base.prisma.payment.findUniqueOrThrow({ where: { id: v.paymentId } });
    c4m.poser(t.providerPaymentId!, { status: 'expired' });
    expect((await lire(entetes, commande.id)).status).toBe('expired');

    c4m.poser(t.providerPaymentId!, { status: 'paid' });
    const bilan = await paiements.rattraperC4M(base.prisma, DEPS_C4M);
    expect(bilan.interrompu).toBe(false);
    expect((await lire(entetes, commande.id)).orderStatus).toBe('paid');
  });

  it('une tentative jamais partie après 10 minutes : échouée par le rattrapage', async () => {
    const { commande } = await uneCommande();
    const t = await base.prisma.payment.create({
      data: {
        orderId: commande.id,
        rank: 'pivot',
        beneficiaryType: 'jp',
        destinationMsisdn: 'C4M',
        amount: 53_000,
        status: 'initiated',
        idempotencyKey: `JP-orph-${crypto.randomUUID()}`,
        merchantReference: `JP-orph-${crypto.randomUUID()}`,
        provider: 'c4m',
        createdAt: new Date(Date.now() - 11 * 60_000),
      },
    });
    const bilan = await paiements.rattraperC4M(base.prisma, DEPS_C4M);
    expect(bilan.abandonnees).toBeGreaterThanOrEqual(1);
    expect((await base.prisma.payment.findUniqueOrThrow({ where: { id: t.id } })).status).toBe(
      'failed',
    );
  });
});

describe('Lot P — le client C4M et ses règles', () => {
  const p: PaiementC4M = {
    id: 'XP-3F9A1C0B7E2D4A6B8C10',
    status: 'pending',
    method: 'mvola',
    amount_mga: 25_000,
  };

  it('envoie la clé d’idempotence, le montant, le numéro ; 422 → refus ; 5xx ou corps inconnu → panne', async () => {
    const appels: { url: string; init: RequestInit }[] = [];
    const reponses = [
      new Response(JSON.stringify({ success: true, data: p }), { status: 201 }),
      new Response(JSON.stringify({ success: false, error: { code: 'VALIDATION_ERROR' } }), {
        status: 422,
      }),
      new Response('{}', { status: 502 }),
      new Response('{"bizarre":true}', { status: 200 }),
    ];
    const faux = (async (url: string, init: RequestInit) => {
      appels.push({ url, init });
      return reponses.shift()!;
    }) as unknown as typeof fetch;
    const c = clientC4M({ cle: 'c4m_sk_test_x', urlBase: 'https://c4m.test/v1', fetch: faux });
    const demande: DemandeC4M = {
      reference: 'JP-1042-1',
      montant: 25_000,
      telephone: '0341234567',
      nom: 'Hanta',
      description: 'Commande #1042',
      referenceExterne: '1042',
      paymentId: '00000000-0000-4000-8000-000000000001',
    };
    expect((await c.creer(demande)).id).toBe(p.id);
    const h = appels[0]!.init.headers as Record<string, string>;
    expect(appels[0]!.url).toBe('https://c4m.test/v1/payments');
    expect(h['Idempotency-Key']).toBe('JP-1042-1');
    expect(h['Authorization']).toBe('Bearer c4m_sk_test_x');
    expect(JSON.parse(appels[0]!.init.body as string)).toMatchObject({
      amount_mga: 25_000,
      method: 'mvola',
      external_reference: '1042',
      customer: { phone: '0341234567' },
    });
    await expect(c.creer(demande)).rejects.toBeInstanceOf(DemandeRefuseeC4M);
    await expect(c.creer(demande)).rejects.toBeInstanceOf(PrestataireIndisponible);
    await expect(c.relire(p.id)).rejects.toBeInstanceOf(PrestataireIndisponible);
  });

  it('les statuts C4M dans les mots du module', () => {
    expect(etatDepuisC4M({ ...p, status: 'paid' })).toMatchObject({
      lien: 'PAID',
      tentative: 'SUCCESS',
      methode: 'MVOLA',
      referencePrestataire: p.id,
    });
    expect(etatDepuisC4M({ ...p, status: 'expired' }).lien).toBe('EXPIRED');
    expect(etatDepuisC4M({ ...p, status: 'failed', failure_reason: 'x' })).toMatchObject({
      lien: 'DISABLED',
      tentative: 'FAILED',
      message: 'x',
    });
    expect(etatDepuisC4M(p).lien).toBe('ACTIVE');
  });

  it('la signature : bonne, fausse, trop vieille, absente', () => {
    const t = 1_761_469_200;
    const corps = '{"id":"evt_1"}';
    const v1 = createHmac('sha256', SECRET).update(`${t}.${corps}`).digest('hex');
    expect(verifierSignature(corps, `t=${t},v1=${v1}`, SECRET, t + 10)).toBe(true);
    expect(verifierSignature(`${corps} `, `t=${t},v1=${v1}`, SECRET, t)).toBe(false);
    expect(verifierSignature(corps, `t=${t},v1=${v1}`, SECRET, t + 301)).toBe(false);
    expect(verifierSignature(corps, undefined, SECRET, t)).toBe(false);
    expect(verifierSignature(corps, `t=${t},v1=zz`, SECRET, t)).toBe(false);
  });

  it('configC4M : rien → null ; la clé sans le secret → refus ; les formes', () => {
    expect(configC4M({})).toBeNull();
    expect(() => configC4M({ C4M_CLE: 'c4m_sk_test_x' })).toThrow(/ensemble/);
    expect(() => configC4M({ C4M_CLE: 'cle', C4M_WEBHOOK_SECRET: 'whsec_x' })).toThrow(/c4m_sk_/);
    expect(() => configC4M({ C4M_CLE: 'c4m_sk_test_x', C4M_WEBHOOK_SECRET: 'x' })).toThrow(
      /whsec_/,
    );
    expect(configC4M({ C4M_CLE: 'c4m_sk_test_x', C4M_WEBHOOK_SECRET: 'whsec_x' })).toEqual({
      cle: 'c4m_sk_test_x',
      secretWebhook: 'whsec_x',
      urlBase: 'https://host-api.c4m.mg/api/pay/v1',
      modeTest: true,
    });
  });
});
