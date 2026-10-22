/** F5.2 — statuts de livraison partagés. Spec : docs/specs/F5.2-statuts-livraison.md §6 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  article,
  cart,
  dispute,
  notification,
  order,
  payment,
  shipping,
  storefront,
} from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { stockageMemoire } from '../src/plateforme/stockage.js';
import { enregistrerRoutesCatalogue } from '../src/modules/catalogue/routes.js';
import { enregistrerRoutesCommande } from '../src/modules/commande/routes.js';
import { enregistrerRoutesNotification } from '../src/modules/notification/routes.js';
import { enregistrerRoutesLitige } from '../src/modules/litige/routes.js';
import { service as commandeService } from '../src/modules/commande/index.js';
import { service as paiementService } from '../src/modules/paiement/index.js';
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
      enregistrerRoutesCatalogue(f, db, new Limiteur(), stockageMemoire('https://m.test'));
      enregistrerRoutesNotification(f, db, new Limiteur());
      enregistrerRoutesLitige(f, db, stockageMemoire('https://m.test'), new Limiteur());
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

/**
 * Une commande de 2 robes (25 000 Ar) + 3 000 de livraison, sur un stock de
 * `stock`. F3.14 — `origine` : prise depuis la fiche, ou pendant un direct.
 */
async function uneCommande(stock = 5, origine: 'catalogue' | 'direct' = 'catalogue') {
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
  const direct =
    origine === 'direct'
      ? await base.prisma.liveStream.create({
          data: {
            shopId: shop.id,
            title: 'Direct du soir',
            status: 'ongoing',
            scheduledStartAt: new Date(),
            startedAt: new Date(),
          },
        })
      : null;
  const r = await reservations.reserver(
    base.prisma,
    { userId: a.id },
    {
      variantId: variant.id,
      quantity: 2,
      origin: origine,
      ...(direct ? { liveStreamId: direct.id } : {}),
    },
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

// ── F5.11 — le fil de remise (docs/specs/F5.11-fil-remise.md §6) ─────────────

const JOUR = 86_400_000;
const fil = (entetes: Record<string, string>, id: string) =>
  app.inject({ method: 'GET', url: order.PATHS.remise(id), headers: entetes });
const ecrireFil = (entetes: Record<string, string>, id: string, text: string) =>
  app.inject({
    method: 'POST',
    url: order.PATHS.remiseMessages(id),
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
    payload: { text },
  });
const proposer = (entetes: Record<string, string>, id: string, location: string, dansJours = 2) =>
  app.inject({
    method: 'PUT',
    url: order.PATHS.remisePoint(id),
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
    payload: { location, time: new Date(Date.now() + dansJours * JOUR).toISOString() },
  });
const accepter = (entetes: Record<string, string>, id: string, proposedAt: string) =>
  app.inject({
    method: 'POST',
    url: order.PATHS.remiseAccord(id),
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
    payload: { proposedAt },
  });

describe('F5.11 — le fil de remise', () => {
  it('D2 — jamais écrit : un fil vide, rien en base ; l’autre partie nommée', async () => {
    const x = await payee();
    const r = await fil(x.a.entetes, x.commande.id);
    expect(r.statusCode).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(order.HandoverThreadSchema.parse(r.json())).toEqual({
      orderId: x.commande.id,
      number: x.commande.number,
      open: true,
      counterpart: { name: 'Miora' },
      point: null,
      messages: [],
    });
    expect(await base.prisma.handoverThread.count({ where: { orderId: x.commande.id } })).toBe(0);
  });

  it('RF-5, RF-6 — les messages des deux côtés, « mine » relatif, l’autre prévenu', async () => {
    const x = await payee();
    expect((await ecrireFil(x.a.entetes, x.commande.id, '  Après 16 h ?  ')).statusCode).toBe(200);
    const t = order.HandoverThreadSchema.parse(
      (await ecrireFil(x.boutique, x.commande.id, 'D’accord')).json(),
    );
    expect(t.messages.map((m) => [m.text, m.mine])).toEqual([
      ['Après 16 h ?', false],
      ['D’accord', true],
    ]);
    const lu = order.HandoverThreadSchema.parse((await fil(x.a.entetes, x.commande.id)).json());
    expect(lu.messages.map((m) => m.mine)).toEqual([true, false]);
    const f = await base.prisma.handoverThread.findUniqueOrThrow({
      where: { orderId: x.commande.id },
    });
    expect(f.participants).toEqual([x.a.id, x.vendeuse]);
    expect(
      await base.prisma.notification.count({
        where: { recipientId: x.vendeuse, type: 'remise.message' },
      }),
    ).toBe(1);
    expect((await ecrireFil(x.a.entetes, x.commande.id, '   ')).statusCode).toBe(400);
  });

  it('RF-1, RB8 — hors des participants : 404, même pour l’acheteuse retirée de la liste', async () => {
    const x = await payee();
    const y = await payee();
    expect((await fil(y.a.entetes, x.commande.id)).statusCode).toBe(404);
    expect((await ecrireFil(y.boutique, x.commande.id, 'Bonjour')).statusCode).toBe(404);
    await ecrireFil(x.boutique, x.commande.id, 'Bonjour');
    // Le cadeau (épique 16) : la liste est la bénéficiaire et la boutique.
    await base.prisma.handoverThread.update({
      where: { orderId: x.commande.id },
      data: { participants: [y.a.id, x.vendeuse] },
    });
    expect((await fil(x.a.entetes, x.commande.id)).statusCode).toBe(404);
    expect((await ecrireFil(x.a.entetes, x.commande.id, 'Moi ?')).statusCode).toBe(404);
  });

  it('RF-2 — jamais payée : 404 ; reçue : lecture seule (FIL_FERME)', async () => {
    const z = await uneCommande();
    expect((await fil(z.a.entetes, z.commande.id)).statusCode).toBe(404);
    const x = await payee();
    await ecrireFil(x.a.entetes, x.commande.id, 'Bonjour');
    await avancer(x.boutique, x.commande.id, { status: 'preparing' });
    await avancer(x.boutique, x.commande.id, { status: 'shipped' });
    await recue(x.a.entetes, x.commande.id);
    const r = await ecrireFil(x.boutique, x.commande.id, 'Merci');
    expect([r.statusCode, r.json().code]).toEqual([409, 'FIL_FERME']);
    const t = order.HandoverThreadSchema.parse((await fil(x.boutique, x.commande.id)).json());
    expect([t.open, t.messages.length]).toEqual([false, 1]);
  });

  it('RF-3, RF-4, RF-8 — proposer, remplacer, accepter ce qu’on a lu, une fois ; le bordereau', async () => {
    const x = await payee();
    const p1 = order.HandoverThreadSchema.parse(
      (await proposer(x.a.entetes, x.commande.id, 'Isoraka, pharmacie')).json(),
    ).point!;
    expect(p1.proposedByMe).toBe(true);
    const soi = await accepter(x.a.entetes, x.commande.id, p1.proposedAt);
    expect([soi.statusCode, soi.json().code]).toEqual([409, 'ACCORD_PAR_L_AUTRE']);

    const p2 = order.HandoverThreadSchema.parse(
      (await proposer(x.boutique, x.commande.id, 'Analakely, devant la poste', 3)).json(),
    ).point!;
    const perime = await accepter(x.a.entetes, x.commande.id, p1.proposedAt);
    expect([perime.statusCode, perime.json().code]).toEqual([409, 'PROPOSITION_CHANGEE']);

    const ok = order.HandoverThreadSchema.parse(
      (await accepter(x.a.entetes, x.commande.id, p2.proposedAt)).json(),
    );
    expect(ok.point).toMatchObject({ location: 'Analakely, devant la poste', proposedByMe: false });
    expect(ok.point!.agreedAt).not.toBeNull();
    const encore = await accepter(x.a.entetes, x.commande.id, p2.proposedAt);
    expect(encore.json().point.agreedAt).toBe(ok.point!.agreedAt);

    const fige = await proposer(x.boutique, x.commande.id, 'Ailleurs');
    expect([fige.statusCode, fige.json().code]).toEqual([409, 'POINT_CONVENU']);
    expect(
      await base.prisma.notification.count({
        where: { recipientId: x.vendeuse, type: 'remise.agreed' },
      }),
    ).toBe(1);
    const b = order.PackingSlipSchema.parse((await bordereau(x.boutique, x.commande.id)).json());
    expect(b.handover).toEqual({ location: 'Analakely, devant la poste', time: p2.time });
  });

  it('RF-3 — un moment passé ou à plus de 60 jours : MOMENT_HORS_DELAI ; rien sur le bordereau sans accord', async () => {
    const x = await payee();
    for (const jours of [-1, 61]) {
      const r = await proposer(x.a.entetes, x.commande.id, 'Isoraka', jours);
      expect([r.statusCode, r.json().code]).toEqual([400, 'MOMENT_HORS_DELAI']);
    }
    await proposer(x.a.entetes, x.commande.id, 'Isoraka');
    expect((await bordereau(x.boutique, x.commande.id)).json().handover).toBeNull();
  });

  it('RF-5 — les messages en ajout seul : ni UPDATE ni DELETE pour jp_app', async () => {
    const x = await payee();
    await ecrireFil(x.a.entetes, x.commande.id, 'Bonjour');
    await expect(
      base.appli.query(`UPDATE handover_message SET text = 'autre'`),
    ).rejects.toMatchObject({ code: '42501' });
    await expect(base.appli.query(`DELETE FROM handover_message`)).rejects.toMatchObject({
      code: '42501',
    });
  });
});

// ── F5.9 — le délai avant l'achat (docs/specs/F5.9-delai-avant-achat.md §6) ───

const HEURE = 3_600_000;

/** Une commande payée puis expédiée, la paie datée `heures` avant l'expédition. */
async function expediee(heures: number, x?: Awaited<ReturnType<typeof uneCommande>>) {
  const y = x ?? (await payee());
  await avancer(y.boutique, y.commande.id, { status: 'preparing' });
  await avancer(y.boutique, y.commande.id, { status: 'shipped' });
  const [e] = await base.prisma.$queryRaw<{ at: Date }[]>`
    SELECT e.occurred_at AS at FROM shipment_event e JOIN shipment s ON s.id = e.shipment_id
     WHERE s.order_id = ${y.commande.id}::uuid AND e.status = 'shipped'`;
  await base.prisma.$executeRaw`
    UPDATE payment SET updated_at = ${new Date(e!.at.getTime() - heures * HEURE)}
     WHERE order_id = ${y.commande.id}::uuid AND status = 'confirmed'`;
  return y;
}

const boutiqueDe = (x: { commande: order.Order }) =>
  base.prisma.shop.findUniqueOrThrow({
    where: { id: x.commande.shop.id },
    select: { averageShippingDelay: true, shippingDelaySample: true },
  });

/** Une autre commande payée de la même boutique : une acheteuse neuve, le même article. */
async function encoreUne(x: Awaited<ReturnType<typeof uneCommande>>) {
  const a = await acheteuse();
  const r = await reservations.reserver(
    base.prisma,
    { userId: a.id },
    { variantId: x.variant.id, quantity: 1, origin: 'catalogue' },
  );
  expect(r.reservation.id).toBeTruthy();
  const rep = await app.inject({
    method: 'POST',
    url: order.PATHS.commandes,
    headers: { ...a.entetes, 'idempotency-key': crypto.randomUUID() },
    payload: { shopId: x.commande.shop.id, addressId: a.adresse },
  });
  const commande = order.OrderSchema.parse(rep.json());
  await payer(a.entetes, commande.id, commande.number);
  return { ...x, a, commande };
}

describe('F5.9 — le délai mesuré (RD-1, RD-2)', () => {
  it('sous 3 expéditions : pas de moyenne ; dès 3 : la moyenne en heures arrondies', async () => {
    const x = await uneCommande(10);
    await payer(x.a.entetes, x.commande.id, x.commande.number);
    await expediee(20, x);
    await expediee(30, await encoreUne(x));
    await commandeService.delais.recalculer(base.prisma);
    expect(await boutiqueDe(x)).toEqual({ averageShippingDelay: null, shippingDelaySample: 2 });

    await expediee(41, await encoreUne(x));
    await commandeService.delais.recalculer(base.prisma);
    // (20 + 30 + 41) / 3 = 30,33… → 31 heures.
    expect(await boutiqueDe(x)).toEqual({ averageShippingDelay: 31, shippingDelaySample: 3 });

    const fiche = storefront.ArticlePublicSchema.parse(
      (
        await app.inject({ method: 'GET', url: storefront.PATHS.article(x.variant.articleId) })
      ).json(),
    );
    expect(fiche.shippingDelay).toEqual({ hours: 31, days: 2, source: 'measured', sample: 3 });
    // Rejoué : rien ne change.
    expect(await commandeService.delais.recalculer(base.prisma)).toBe(0);
  });
});

describe('F5.9 — le délai déclaré et la promesse (RD-2 à RD-4)', () => {
  it('la boutique déclare 2 jours : la fiche le dit, le panier date, la commande fige', async () => {
    const x = await uneCommande();
    const r = await app.inject({
      method: 'PUT',
      url: shipping.PATHS.delaiDeclare,
      headers: { ...x.boutique, 'idempotency-key': crypto.randomUUID() },
      payload: { days: 2 },
    });
    expect(r.statusCode).toBe(200);
    expect(article.ShopOwnSchema.parse(r.json())).toMatchObject({
      declaredShippingDays: 2,
      measuredShippingDays: null,
    });

    const fiche = storefront.ArticlePublicSchema.parse(
      (
        await app.inject({ method: 'GET', url: storefront.PATHS.article(x.variant.articleId) })
      ).json(),
    );
    expect(fiche.shippingDelay).toEqual({ hours: 48, days: 2, source: 'declared', sample: 0 });

    const a = await acheteuse();
    await reservations.reserver(
      base.prisma,
      { userId: a.id },
      { variantId: x.variant.id, quantity: 1, origin: 'catalogue' },
    );
    const panier = cart.CartSchema.parse(
      (
        await app.inject({
          method: 'GET',
          url: `${cart.PATHS.panier}?adresse=${a.adresse}`,
          headers: a.entetes,
        })
      ).json(),
    );
    const attendu = shipping.livreVers(new Date(), 2, 1);
    expect(panier.groups[0]).toMatchObject({
      shippingDelay: { days: 2, source: 'declared' },
      deliveredBy: attendu,
    });
    const c = order.OrderSchema.parse(
      (
        await app.inject({
          method: 'POST',
          url: order.PATHS.commandes,
          headers: { ...a.entetes, 'idempotency-key': crypto.randomUUID() },
          payload: { shopId: x.commande.shop.id, addressId: a.adresse },
        })
      ).json(),
    );
    expect(c.announcedDeliveryBy).toBe(attendu);
    const fige = await base.prisma.salesOrder.findUniqueOrThrow({
      where: { id: c.id },
      select: { announcedShippingDays: true },
    });
    expect(fige.announcedShippingDays).toBe(2);
  });

  it('le délai déclaré : 1 à 14 jours ; une acheteuse sans boutique : 403', async () => {
    const x = await uneCommande();
    const put = (entetes: Record<string, string>, days: unknown) =>
      app.inject({
        method: 'PUT',
        url: shipping.PATHS.delaiDeclare,
        headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
        payload: { days },
      });
    expect((await put(x.boutique, 15)).statusCode).toBe(400);
    expect((await put(x.a.entetes, 2)).statusCode).toBe(403);
    expect((await put(x.boutique, null)).json().declaredShippingDays).toBeNull();
  });
});

// ── Lot MVP 3 — la boîte de notifications (docs/specs/F13.3-notifications.md) ──

const boite = async (entetes: Record<string, string>) =>
  notification.NotificationListSchema.parse(
    (await app.inject({ method: 'GET', url: notification.PATHS.liste, headers: entetes })).json(),
  );
const lire = (entetes: Record<string, string>, ids?: string[]) =>
  app.inject({
    method: 'POST',
    url: notification.PATHS.lues,
    headers: entetes,
    payload: ids ? { ids } : {},
  });

describe('Lot MVP 3 — la boîte de notifications', () => {
  it('chaque partie voit les siennes, et l’appui mène au bon écran', async () => {
    const x = await payee();
    await ecrireFil(x.a.entetes, x.commande.id, 'Bonjour');

    const b = await boite(x.boutique);
    const recue = b.items.find((n) => n.type === 'commande.recue');
    expect(recue?.target).toEqual({ kind: 'commandeRecue', id: x.commande.id });
    expect(b.items.find((n) => n.type === 'remise.message')?.target).toEqual({
      kind: 'remiseBoutique',
      id: x.commande.id,
    });
    expect(b.unread).toBe(b.items.filter((n) => !n.read).length);

    const a = await boite(x.a.entetes);
    expect(a.items.find((n) => n.type === 'commande.payee')?.target).toEqual({
      kind: 'commande',
      id: x.commande.id,
    });
    // Celles de l'autre partie n'y sont pas.
    expect(a.items.some((n) => n.type === 'commande.recue')).toBe(false);
  });

  it('marquer lues : une, puis toutes ; jamais celles d’un autre', async () => {
    const x = await payee();
    await ecrireFil(x.a.entetes, x.commande.id, 'Un');
    await ecrireFil(x.a.entetes, x.commande.id, 'Deux');
    const avant = await boite(x.boutique);
    const [premiere] = avant.items;

    // L'acheteuse tente de marquer celle de la boutique : rien ne bouge.
    await lire(x.a.entetes, [premiere!.id]);
    expect((await boite(x.boutique)).unread).toBe(avant.unread);

    const r = await lire(x.boutique, [premiere!.id]);
    expect(r.json().unread).toBe(avant.unread - 1);
    expect((await lire(x.boutique)).json().unread).toBe(0);
    expect((await boite(x.boutique)).items.every((n) => n.read)).toBe(true);
    expect((await lire(x.boutique, ['pas-un-uuid'])).statusCode).toBe(400);
  });
});

// ── Lot MVP 4 — le signalement (docs/specs/F6.3-signalement.md §6) ───────────

const signaler = (entetes: Record<string, string>, id: string, corps: object) =>
  app.inject({
    method: 'POST',
    url: dispute.PATHS.ouvrir(id),
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
    payload: corps,
  });
const repondre = (entetes: Record<string, string>, disputeId: string, corps: object) =>
  app.inject({
    method: 'POST',
    url: dispute.PATHS.messages(disputeId),
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
    payload: corps,
  });
const regler = (entetes: Record<string, string>, disputeId: string) =>
  app.inject({
    method: 'POST',
    url: dispute.PATHS.resoudre(disputeId),
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
  });
const PROBLEME = { reason: 'damaged', description: 'La robe est arrivée déchirée au col.' };

/** Une commande payée puis expédiée : on peut signaler. */
async function partie() {
  const x = await payee();
  await avancer(x.boutique, x.commande.id, { status: 'preparing' });
  await avancer(x.boutique, x.commande.id, { status: 'shipped' });
  return x;
}

describe('Lot MVP 4 — le signalement (F6.3, F6.4)', () => {
  it('RS-1 — rien n’est parti : impossible ; la boutique et un tiers : 404', async () => {
    const x = await payee();
    const tot = await signaler(x.a.entetes, x.commande.id, PROBLEME);
    expect([tot.statusCode, tot.json().code]).toEqual([409, 'SIGNALEMENT_IMPOSSIBLE']);
    await avancer(x.boutique, x.commande.id, { status: 'preparing' });
    await avancer(x.boutique, x.commande.id, { status: 'shipped' });
    expect((await signaler(x.boutique, x.commande.id, PROBLEME)).statusCode).toBe(404);
    const y = await payee();
    expect((await signaler(y.a.entetes, x.commande.id, PROBLEME)).statusCode).toBe(404);
    expect(
      (await signaler(x.a.entetes, x.commande.id, { reason: 'damaged', description: 'court' }))
        .statusCode,
    ).toBe(400);
  });

  it('ouvert : compte dans la note, la boutique prévenue ; un seul dossier ouvert (RS-2)', async () => {
    const x = await partie();
    const r = await signaler(x.a.entetes, x.commande.id, PROBLEME);
    expect(r.statusCode).toBe(201);
    const d = dispute.DisputeSchema.parse(r.json());
    expect(d).toMatchObject({
      status: 'open',
      role: 'buyer',
      countsInScore: true,
      reason: 'damaged',
    });
    expect(d.messages).toHaveLength(1);
    const ligne = await base.prisma.orderDispute.findUniqueOrThrow({ where: { id: d.id } });
    expect(ligne.shopId).toBe(x.commande.shop.id);
    expect(
      await base.prisma.notification.count({
        where: { recipientId: x.vendeuse, type: 'signalement.opened' },
      }),
    ).toBe(1);
    const encore = await signaler(x.a.entetes, x.commande.id, PROBLEME);
    expect([encore.statusCode, encore.json().code]).toEqual([409, 'DOSSIER_DEJA_OUVERT']);
  });

  it('le fil : la boutique répond (en discussion), propose ; seule elle propose', async () => {
    const x = await partie();
    const d = dispute.DisputeSchema.parse(
      (await signaler(x.a.entetes, x.commande.id, PROBLEME)).json(),
    );
    const faux = await repondre(x.a.entetes, d.id, { text: 'Je propose…', proposition: true });
    expect([faux.statusCode, faux.json().code]).toEqual([403, 'PROPOSITION_RESERVEE']);
    await repondre(x.boutique, d.id, { text: 'Désolée, je regarde.' });
    const p = dispute.DisputeSchema.parse(
      (
        await repondre(x.boutique, d.id, {
          text: 'Je vous renvoie une robe neuve.',
          proposition: true,
        })
      ).json(),
    );
    expect(p.status).toBe('discussing');
    expect(p.role).toBe('shop');
    expect(p.messages.map((m) => [m.kind, m.mine])).toEqual([
      ['message', false],
      ['message', true],
      ['proposition', true],
    ]);
    // La même vue des deux côtés, « mine » relatif.
    const vue = dispute.DisputeSchema.parse(
      (
        await app.inject({
          method: 'GET',
          url: dispute.PATHS.ouvrir(x.commande.id),
          headers: x.a.entetes,
        })
      ).json(),
    );
    expect(vue.messages.map((m) => m.mine)).toEqual([true, false, false]);
  });

  it('RS-6 — seule l’acheteuse règle ; réglé : ne compte plus, fil clos, rejouable', async () => {
    const x = await partie();
    const d = dispute.DisputeSchema.parse(
      (await signaler(x.a.entetes, x.commande.id, PROBLEME)).json(),
    );
    const parBoutique = await regler(x.boutique, d.id);
    expect([parBoutique.statusCode, parBoutique.json().code]).toEqual([403, 'RESOLUTION_RESERVEE']);
    const r = dispute.DisputeSchema.parse((await regler(x.a.entetes, d.id)).json());
    expect([r.status, r.countsInScore, r.resolvedAt !== null]).toEqual(['resolved', false, true]);
    expect((await regler(x.a.entetes, d.id)).json().resolvedAt).toBe(r.resolvedAt);
    const clos = await repondre(x.boutique, d.id, { text: 'Merci' });
    expect([clos.statusCode, clos.json().code]).toEqual([409, 'SIGNALEMENT_CLOS']);
    // Un nouveau problème peut être signalé ensuite.
    expect((await signaler(x.a.entetes, x.commande.id, PROBLEME)).statusCode).toBe(201);
  });

  it('la base : on ne cesse pas de compter sans régler ; les messages ne se réécrivent pas', async () => {
    const x = await partie();
    const d = dispute.DisputeSchema.parse(
      (await signaler(x.a.entetes, x.commande.id, PROBLEME)).json(),
    );
    await expect(
      base.appli.query(`UPDATE order_dispute SET counts_in_score = false WHERE id = $1`, [d.id]),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      base.appli.query(`UPDATE dispute_message SET text = 'autre'`),
    ).rejects.toMatchObject({
      code: '42501',
    });
  });

  it('F6.4 — une photo : trois WebP, jointe sous la clé de son auteur', async () => {
    const x = await partie();
    const png = await (
      await import('sharp')
    )
      .default({
        create: { width: 40, height: 30, channels: 3, background: '#c33' },
      })
      .png()
      .toBuffer();
    const envoi = await app.inject({
      method: 'POST',
      url: dispute.PATHS.photos,
      headers: {
        ...x.a.entetes,
        'idempotency-key': crypto.randomUUID(),
        'content-type': 'image/png',
      },
      payload: png,
    });
    expect(envoi.statusCode).toBe(201);
    const photo = dispute.DisputePhotoSchema.parse(envoi.json());
    const d = dispute.DisputeSchema.parse(
      (await signaler(x.a.entetes, x.commande.id, { ...PROBLEME, photoIds: [photo.id] })).json(),
    );
    expect(d.messages[0]?.photos).toEqual([photo.urls]);
    expect(photo.urls.thumb).toContain(`litiges/${x.a.id}/${photo.id}`);
  });
});

// ── Lot MVP 5 — les avis vérifiés (docs/specs/F6.1-avis.md §6) ───────────────

const noter = (entetes: Record<string, string>, id: string, corps: object) =>
  app.inject({
    method: 'POST',
    url: dispute.PATHS.avis(id),
    headers: { ...entetes, 'idempotency-key': crypto.randomUUID() },
    payload: corps,
  });

/** Une commande reçue par l'acheteuse : elle peut noter. */
async function recueParAcheteuse() {
  const x = await payee();
  await avancer(x.boutique, x.commande.id, { status: 'preparing' });
  await avancer(x.boutique, x.commande.id, { status: 'shipped' });
  await recue(x.a.entetes, x.commande.id);
  return x;
}

describe('Lot MVP 5 — les avis vérifiés (F6.1)', () => {
  it('RV-1 — pas reçue : impossible ; la boutique ou un tiers : 404', async () => {
    const x = await payee();
    const tot = await noter(x.a.entetes, x.commande.id, { note: 5 });
    expect([tot.statusCode, tot.json().code]).toEqual([409, 'AVIS_IMPOSSIBLE']);
    expect((await noter(x.boutique, x.commande.id, { note: 5 })).statusCode).toBe(404);
    expect((await noter(x.a.entetes, x.commande.id, { note: 6 })).statusCode).toBe(400);
  });

  it('reçue : l’avis, la boutique prévenue, la vitrine et la commande le montrent ; une fois', async () => {
    const x = await recueParAcheteuse();
    const r = await noter(x.a.entetes, x.commande.id, {
      note: 4,
      sizeFit: 'runs_small',
      text: '  Belle robe, taille petit.  ',
    });
    expect(r.statusCode).toBe(201);
    expect(dispute.MyReviewSchema.parse(r.json())).toMatchObject({
      note: 4,
      sizeFit: 'runs_small',
      text: 'Belle robe, taille petit.',
    });
    expect(
      await base.prisma.notification.count({
        where: { recipientId: x.vendeuse, type: 'avis.recu' },
      }),
    ).toBe(1);
    const vitrine = storefront.StorefrontReviewPageSchema.parse(
      (
        await app.inject({
          method: 'GET',
          url: storefront.PATHS.reviews(x.commande.shop.id),
        })
      ).json(),
    );
    expect(vitrine.elements[0]).toMatchObject({ note: 4, sizeFit: 'runs_small' });
    const c = order.OrderSchema.parse(
      (
        await app.inject({
          method: 'GET',
          url: order.PATHS.commande(x.commande.id),
          headers: x.a.entetes,
        })
      ).json(),
    );
    expect(c.review).toEqual({ note: 4 });
    const encore = await noter(x.a.entetes, x.commande.id, { note: 1 });
    expect([encore.statusCode, encore.json().code]).toEqual([409, 'AVIS_DEJA_LAISSE']);
    const mien = await app.inject({
      method: 'GET',
      url: dispute.PATHS.avis(x.commande.id),
      headers: x.a.entetes,
    });
    expect(mien.json().note).toBe(4);
  });
});

// ── Lot MVP 6 — ce que JP doit, et ce qu'il verse (docs/specs/F4.13-reversements.md) ──

const argent = async (entetes: Record<string, string>) =>
  payment.ShopMoneySchema.parse(
    (await app.inject({ method: 'GET', url: payment.PATHS.argent, headers: entetes })).json(),
  );

/** Le net crédité à la boutique pour cette commande (vente moins commission). */
async function netBoutique(orderId: string) {
  const e = await base.prisma.ledgerEntry.findFirstOrThrow({
    where: { account: 'shop', type: 'encaissement', payment: { orderId } },
    select: { amount: true, holderId: true },
  });
  return e;
}

describe('Lot MVP 6 — l’argent de la boutique (compte unique)', () => {
  it('payée : en attente ; reçue : disponible ; un signalement ouvert la remet en attente', async () => {
    const x = await payee();
    const { amount: net } = await netBoutique(x.commande.id);
    expect(await argent(x.boutique)).toMatchObject({
      availableAriary: 0,
      pendingAriary: net,
      paidOutAriary: 0,
    });
    await avancer(x.boutique, x.commande.id, { status: 'preparing' });
    await avancer(x.boutique, x.commande.id, { status: 'shipped' });
    await recue(x.a.entetes, x.commande.id);
    const recueA = await argent(x.boutique);
    expect([recueA.availableAriary, recueA.pendingAriary]).toEqual([net, 0]);
    expect(recueA.movements[0]).toMatchObject({
      kind: 'sale',
      amountAriary: net,
      orderNumber: x.commande.number,
    });
    const d = dispute.DisputeSchema.parse(
      (await signaler(x.a.entetes, x.commande.id, PROBLEME)).json(),
    );
    expect((await argent(x.boutique)).availableAriary).toBe(0);
    await regler(x.a.entetes, d.id);
    expect((await argent(x.boutique)).availableAriary).toBe(net);
    // Une acheteuse sans boutique : 403.
    expect(
      (await app.inject({ method: 'GET', url: payment.PATHS.argent, headers: x.a.entetes }))
        .statusCode,
    ).toBe(403);
  });

  it('verser : jamais au-delà du disponible ; inscrit, prévenu, rejouable par sa référence', async () => {
    const x = await recueParAcheteuse();
    const { amount: net, holderId } = await netBoutique(x.commande.id);
    const shopId = holderId!;
    await expect(
      paiementService.argent.reverser(base.prisma, shopId, net + 1, 'MV-trop'),
    ).rejects.toBeInstanceOf(paiementService.argent.RefusArgent);
    const ref = `MV-${crypto.randomUUID()}`;
    const r = await paiementService.argent.reverser(base.prisma, shopId, net - 1000, ref);
    expect(r).toEqual({ deja: false, disponibleApres: 1000 });
    expect(await paiementService.argent.reverser(base.prisma, shopId, net - 1000, ref)).toEqual({
      deja: true,
      disponibleApres: 1000,
    });
    const a = await argent(x.boutique);
    expect([a.availableAriary, a.paidOutAriary]).toEqual([1000, net - 1000]);
    expect(a.movements[0]).toMatchObject({
      kind: 'payout',
      amountAriary: -(net - 1000),
      reference: ref,
    });
    expect(
      await base.prisma.notification.count({
        where: { recipientId: x.vendeuse, type: 'argent.verse' },
      }),
    ).toBe(1);
    const [s] = await paiementService.argent.soldes(base.prisma, shopId);
    expect(s).toMatchObject({ disponible: 1000, verse: net - 1000 });
  });

  it('annulée après paiement : rien de dû à la boutique ; l’acheteuse à rembourser, une fois', async () => {
    const x = await payee();
    await annuler(x.a.entetes, x.commande.id);
    expect(await argent(x.boutique)).toMatchObject({ availableAriary: 0, pendingAriary: 0 });
    const [du] = await paiementService.argent.remboursementsDus(base.prisma, x.a.id);
    expect(du?.montant).toBeGreaterThan(0);
    const ref = `MV-${crypto.randomUUID()}`;
    await expect(
      paiementService.argent.rembourser(base.prisma, x.a.id, du!.montant + 1, ref),
    ).rejects.toBeInstanceOf(paiementService.argent.RefusArgent);
    expect(await paiementService.argent.rembourser(base.prisma, x.a.id, du!.montant, ref)).toEqual({
      deja: false,
      resteDu: 0,
    });
    expect(await paiementService.argent.remboursementsDus(base.prisma, x.a.id)).toEqual([]);
  });
});

// ── F3.14 — hors direct, le même parcours (docs/specs/F3.14-hors-direct.md) ──

describe('F3.14 — une commande, quelle que soit son origine, suit le même parcours (R-H1)', () => {
  it.each(['catalogue', 'direct'] as const)(
    '%s : payée → préparée → expédiée → livrée → reçue, sans mouvement d’argent à la réception, signalable',
    async (origine) => {
      const x = await uneCommande(5, origine);
      expect(x.commande.origin).toBe(origine);
      const ligne = await base.prisma.salesOrder.findUniqueOrThrow({
        where: { id: x.commande.id },
        select: { directId: true },
      });
      // Le direct de la réservation suit la commande (F11.7, mesure 2).
      expect(ligne.directId !== null).toBe(origine === 'direct');

      await payer(x.a.entetes, x.commande.id, x.commande.number);
      for (const etape of [
        { status: 'preparing' },
        { status: 'shipped', method: 'coursier' },
        { status: 'delivered' },
      ]) {
        expect((await avancer(x.boutique, x.commande.id, etape)).statusCode).toBe(200);
      }
      const ecritures = () =>
        base.prisma.ledgerEntry.count({ where: { payment: { orderId: x.commande.id } } });
      const avant = await ecritures();
      const r = await recue(x.a.entetes, x.commande.id);
      const c = order.OrderSchema.parse(r.json());
      expect([r.statusCode, c.status, c.origin]).toEqual([200, 'confirmed', origine]);
      // DP-07 — la réception ne déplace pas d'argent : le grand livre est inchangé.
      expect(await ecritures()).toBe(avant);
      expect(c.timeline.map((e) => e.status)).toEqual([
        'paid',
        'preparing',
        'shipped',
        'delivered',
        'confirmed',
      ]);

      // F6.3 — le même signalement, quelle que soit l'origine.
      const s = await app.inject({
        method: 'POST',
        url: dispute.PATHS.ouvrir(x.commande.id),
        headers: { ...x.a.entetes, 'idempotency-key': crypto.randomUUID() },
        payload: { reason: 'damaged', description: 'La robe est arrivée déchirée au col.' },
      });
      expect(s.statusCode).toBe(201);

      // Une seule file côté boutique, l'origine en donnée.
      const file = order.ShopOrderListSchema.parse(
        (
          await app.inject({
            method: 'GET',
            url: order.PATHS.boutique,
            headers: x.boutique,
          })
        ).json(),
      );
      expect(file.items.find((o) => o.id === x.commande.id)?.origin).toBe(origine);
    },
  );
});
