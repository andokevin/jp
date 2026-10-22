/** F5.2 — statuts de livraison partagés. Spec : docs/specs/F5.2-statuts-livraison.md §6 */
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
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('liv') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  const adresse = await base.prisma.address.create({
    data: { userId: u.id, libelle: 'Maison', quartier: 'Isoraka' },
  });
  return { id: u.id, entetes: enTeteBearer(s.jetonAcces), adresse: adresse.id };
}

/** Une commande de 2 robes (25 000 Ar) + 3 000 de livraison, sur un stock de `stock`. */
async function uneCommande(stock = 5) {
  const a = await acheteuse();
  const v = await base.prisma.user.create({ data: { email: unEmailNeuf('livv') } });
  const shop = await base.prisma.shop.create({
    data: {
      userId: v.id,
      name: 'Miora',
      slug: `liv-${crypto.randomUUID()}`,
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

const avancer = (entetes: Record<string, string>, id: string, corps: object) =>
  app.inject({
    method: 'POST',
    url: order.PATHS.boutiqueStatut(id),
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
    payload: corps,
  });

const recue = (entetes: Record<string, string>, id: string) =>
  app.inject({
    method: 'POST',
    url: order.PATHS.recue(id),
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
  });

/** Une commande payée, prête à préparer. */
async function payee() {
  const x = await uneCommande();
  await payer(x.a.entetes, x.commande.id, x.commande.number);
  return x;
}

describe('F5.2 — la boutique avance (RL-1, RL-2)', () => {
  it('préparation → expédiée (moyen) → livrée : la frise, l’auteur, l’acheteuse prévenue à chaque étape', async () => {
    const x = await payee();
    expect((await avancer(x.boutique, x.commande.id, { status: 'preparing' })).statusCode).toBe(
      200,
    );
    await avancer(x.boutique, x.commande.id, { status: 'shipped', method: 'coursier' });
    const c = order.OrderSchema.parse(
      (await avancer(x.boutique, x.commande.id, { status: 'delivered' })).json(),
    );
    expect(c.status).toBe('delivered');
    expect(c.shippingMethod).toBe('coursier');
    expect(c.timeline.map((e) => [e.status, e.by])).toEqual([
      ['paid', null],
      ['preparing', 'shop'],
      ['shipped', 'shop'],
      ['delivered', 'shop'],
    ]);
    const types = await base.prisma.notification.findMany({
      where: {
        recipientId: x.a.id,
        type: { in: ['commande.preparing', 'commande.shipped', 'commande.delivered'] },
      },
      select: { type: true },
    });
    expect(types).toHaveLength(3);
    // R-L3 — la même frise de l'autre côté.
    const vueAcheteuse = (
      await app.inject({
        method: 'GET',
        url: order.PATHS.commande(x.commande.id),
        headers: x.a.entetes,
      })
    ).json();
    expect(vueAcheteuse.timeline).toEqual(c.timeline);
  });

  it('une étape sautée : TRANSITION_INTERDITE ; le moyen hors de l’expédition : 400', async () => {
    const x = await payee();
    const saut = await avancer(x.boutique, x.commande.id, { status: 'shipped' });
    expect([saut.statusCode, saut.json().code]).toEqual([409, 'TRANSITION_INTERDITE']);
    const moyen = await avancer(x.boutique, x.commande.id, {
      status: 'preparing',
      method: 'coursier',
    });
    expect(moyen.statusCode).toBe(400);
  });

  it('RL-4 — rejouée : rien de plus, une seule étape écrite', async () => {
    const x = await payee();
    await avancer(x.boutique, x.commande.id, { status: 'preparing' });
    const deux = await avancer(x.boutique, x.commande.id, { status: 'preparing' });
    expect([deux.statusCode, deux.json().status]).toEqual([200, 'preparing']);
    expect(
      deux.json().timeline.filter((e: { status: string }) => e.status === 'preparing'),
    ).toHaveLength(1);
  });

  it('jamais payée, ou d’une autre boutique : 404', async () => {
    const x = await uneCommande();
    expect((await avancer(x.boutique, x.commande.id, { status: 'preparing' })).statusCode).toBe(
      404,
    );
    const y = await payee();
    expect((await avancer(x.boutique, y.commande.id, { status: 'preparing' })).statusCode).toBe(
      404,
    );
  });
});

describe('F5.2 — l’acheteuse confirme (RL-3)', () => {
  it('expédiée → « J’ai reçu » : livrée puis confirmée à son nom, la boutique prévenue', async () => {
    const x = await payee();
    await avancer(x.boutique, x.commande.id, { status: 'preparing' });
    await avancer(x.boutique, x.commande.id, { status: 'shipped', method: 'main_propre' });
    const c = order.OrderSchema.parse((await recue(x.a.entetes, x.commande.id)).json());
    expect(c.status).toBe('confirmed');
    expect(c.timeline.slice(-2).map((e) => [e.status, e.by])).toEqual([
      ['delivered', 'buyer'],
      ['confirmed', 'buyer'],
    ]);
    expect(
      await base.prisma.notification.count({
        where: { recipientId: x.vendeuse, type: 'commande.confirmed' },
      }),
    ).toBe(1);
    // Rejouée : rien de plus.
    expect((await recue(x.a.entetes, x.commande.id)).json().status).toBe('confirmed');
  });

  it('pas encore expédiée : TRANSITION_INTERDITE ; la commande d’une autre : 404', async () => {
    const x = await payee();
    const r = await recue(x.a.entetes, x.commande.id);
    expect([r.statusCode, r.json().code]).toEqual([409, 'TRANSITION_INTERDITE']);
    const autre = await acheteuse();
    expect((await recue(autre.entetes, x.commande.id)).statusCode).toBe(404);
  });
});

describe('F5.2 — une seule issue (RA-5)', () => {
  it('annulation et expédition en même temps : une seule passe', async () => {
    const x = await payee();
    await avancer(x.boutique, x.commande.id, { status: 'preparing' });
    const [annule, expedie] = await Promise.all([
      annuler(x.a.entetes, x.commande.id),
      avancer(x.boutique, x.commande.id, { status: 'shipped' }),
    ]);
    const final = await base.prisma.salesOrder.findUniqueOrThrow({
      where: { id: x.commande.id },
    });
    if (final.status === 'refunded') {
      expect(annule.statusCode).toBe(200);
      expect(expedie.statusCode).toBe(409);
    } else {
      expect(final.status).toBe('shipped');
      expect([annule.statusCode, annule.json().code]).toEqual([409, 'COMMANDE_EXPEDIEE']);
    }
  });

  it('D2 — la trace est en ajout seul : `jp_app` ne réécrit pas une étape', async () => {
    const x = await payee();
    await avancer(x.boutique, x.commande.id, { status: 'preparing' });
    await expect(
      base.appli.query(`UPDATE shipment_event SET comment = 'réécrit'`),
    ).rejects.toMatchObject({ code: '42501' });
  });
});

// ── F5.1 — le bordereau (docs/specs/F5.1-bordereau.md §6) ────────────────────

const bordereau = (entetes: Record<string, string>, id: string) =>
  app.inject({ method: 'GET', url: order.PATHS.bordereau(id), headers: entetes });

describe('F5.1 — le bordereau', () => {
  it('RBo-1 — numéro, destinataire, quartier, articles et pièces ; jamais en cache', async () => {
    const x = await payee();
    await base.prisma.address.update({
      where: { id: x.a.adresse },
      data: { reperes: 'Portail bleu', telephoneDestinataire: '0341234567' },
    });
    await avancer(x.boutique, x.commande.id, { status: 'preparing' });
    await avancer(x.boutique, x.commande.id, { status: 'shipped', method: 'transporteur' });
    const r = await bordereau(x.boutique, x.commande.id);
    expect(r.statusCode).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const b = order.PackingSlipSchema.parse(r.json());
    expect(b).toMatchObject({
      number: x.commande.number,
      address: { label: 'Maison', neighborhood: 'Isoraka', landmarks: 'Portail bleu' },
      recipient: { phone: '0341234567', phoneVerified: false },
      lines: [{ name: 'Robe wax', quantity: 2 }],
      pieces: 2,
      shippingMethod: 'transporteur',
    });
  });

  it('RBo-3 — sans numéro sur l’adresse : celui du compte, vérifié par SMS', async () => {
    const x = await payee();
    await base.prisma.user.update({
      where: { id: x.a.id },
      data: { phone: '0329876543', phoneVerifiedAt: new Date() },
    });
    const b = (await bordereau(x.boutique, x.commande.id)).json();
    expect(b.recipient).toMatchObject({ phone: '0329876543', phoneVerified: true });
  });

  it('RBo-2, RB8 — jamais payée, annulée, d’une autre boutique : 404 ; l’acheteuse : 403', async () => {
    const x = await uneCommande();
    expect((await bordereau(x.boutique, x.commande.id)).statusCode).toBe(404);
    const y = await payee();
    expect((await bordereau(x.boutique, y.commande.id)).statusCode).toBe(404);
    const r = await bordereau(y.a.entetes, y.commande.id);
    expect([r.statusCode, r.json().code]).toEqual([403, 'BOUTIQUE_ABSENTE']);
    await annuler(y.a.entetes, y.commande.id);
    expect((await bordereau(y.boutique, y.commande.id)).statusCode).toBe(404);
  });
});
