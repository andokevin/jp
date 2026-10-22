/**
 * F11.7 — les quatre mesures fondatrices, sur un jeu de référence dont chaque
 * résultat est calculé à la main (docs/specs/F11.7-mesures.md §5).
 *
 * Période mesurée : la semaine du 1er au 8 janvier 2030. Une ligne datée du
 * 31 décembre 2029 vérifie la borne.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { service as exploitation } from '../src/modules/exploitation/index.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { unEmailNeuf } from './fixtures.js';

const DEPUIS = new Date('2030-01-01T00:00:00Z');
const JUSQUA = new Date('2030-01-08T00:00:00Z');
const AVANT = new Date('2029-12-31T12:00:00Z');
const le = (jour: number, heure = 10) =>
  new Date(`2030-01-0${jour}T${String(heure).padStart(2, '0')}:00:00Z`);

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
  const p = base.prisma;
  const vendeuse = await p.user.create({ data: { email: unEmailNeuf('mes-v') } });
  const shop = await p.shop.create({
    data: { userId: vendeuse.id, name: 'Miora', slug: `mes-${crypto.randomUUID()}` },
  });
  const article = await p.article.create({
    data: { shopId: shop.id, universeKey: 'mode', name: 'Robe', priceAriary: 10_000 },
  });
  const variant = await p.variant.create({ data: { articleId: article.id, stockQuantity: 20 } });
  const [b1, b2, b3, b4] = await Promise.all(
    [1, 2, 3, 4].map((i) => p.user.create({ data: { email: unEmailNeuf(`mes-b${i}`) } })),
  );

  // ── Réservations (mesures 1 et 4) ─────────────────────────────────────────
  const reserver = (
    origin: 'direct' | 'catalogue',
    status: 'consumed' | 'expired' | 'cancelled' | 'active',
    createdAt: Date,
    quantity = 1,
  ) =>
    p.reservation.create({
      data: {
        variantId: variant.id,
        userId: b1!.id,
        origin,
        status,
        quantity,
        createdAt,
        expiresAt: new Date(createdAt.getTime() + 900_000),
      },
    });
  await reserver('direct', 'consumed', le(2));
  await reserver('direct', 'expired', le(2), 2); // 20 000 Ar
  await reserver('direct', 'cancelled', le(2));
  await reserver('catalogue', 'consumed', le(3));
  await reserver('catalogue', 'expired', le(3)); // 10 000 Ar
  await reserver('catalogue', 'active', le(7)); // pas encore jouée
  await reserver('catalogue', 'expired', AVANT); // hors période

  // ── Directs (mesure 2) ────────────────────────────────────────────────────
  const direct = (debut: Date, fin: Date) =>
    p.liveStream.create({
      data: {
        shopId: shop.id,
        title: 'Direct',
        status: 'ended',
        scheduledStartAt: debut,
        startedAt: debut,
        endedAt: fin,
      },
    });
  const l1 = await direct(le(2, 10), le(2, 12)); // 2 h, expédié 1 h après
  const l2 = await direct(le(4, 10), le(4, 11)); // 1 h, expédié 3 h après
  const l3 = await direct(le(5, 10), le(5, 11)); // une commande en préparation

  let n = 0;
  const commande = (
    buyerId: string,
    status: 'shipped' | 'delivered' | 'cancelled' | 'awaiting_payment' | 'preparing',
    createdAt: Date,
    total: number,
    directId?: string,
  ) =>
    p.salesOrder.create({
      data: {
        numero: `M-${++n}`,
        buyerId,
        status,
        origin: directId ? 'direct' : 'catalogue',
        directId: directId ?? null,
        universeKey: 'mode',
        subtotal: total,
        total,
        createdAt,
        ...(status === 'cancelled' ? { cancelledAt: createdAt, cancelledBy: 'buyer' } : {}),
      },
    });
  const expediee = async (orderId: string, quand: Date) => {
    const s = await p.shipment.create({
      data: { orderId, shopId: shop.id, status: 'shipped' },
    });
    await p.shipmentEvent.create({
      data: { shipmentId: s.id, status: 'shipped', occurredAt: quand },
    });
  };
  const paiement = (
    orderId: string,
    status: 'confirmed' | 'failed' | 'expired' | 'initiated',
    createdAt: Date,
  ) =>
    p.payment.create({
      data: {
        orderId,
        beneficiaryType: 'jp',
        destinationMsisdn: '0340000000',
        amount: 10_000,
        status,
        idempotencyKey: crypto.randomUUID(),
        createdAt,
        ...(status === 'confirmed' ? { method: 'mvola', externalReference: 'x' } : {}),
      },
    });

  // ── Commandes et paiements (mesure 3, hypothèses) ─────────────────────────
  const o1 = await commande(b1!.id, 'shipped', le(2, 11), 20_000, l1.id);
  await paiement(o1.id, 'confirmed', le(2, 11));
  await expediee(o1.id, le(2, 13));
  const o2 = await commande(b2!.id, 'delivered', le(3), 10_000);
  await paiement(o2.id, 'failed', le(3));
  await paiement(o2.id, 'confirmed', le(3, 11));
  await p.orderDispute.create({
    data: {
      orderId: o2.id,
      openedById: b2!.id,
      shopId: shop.id,
      universeKey: 'mode',
      reason: 'damaged',
    },
  });
  const o3 = await commande(b3!.id, 'cancelled', le(3), 10_000);
  await paiement(o3.id, 'failed', le(3));
  await paiement(o3.id, 'expired', le(3, 11));
  const o4 = await commande(b4!.id, 'awaiting_payment', le(7), 10_000);
  await paiement(o4.id, 'initiated', le(7));
  // Directs 2 et 3 : leurs commandes datent d'avant la période (hors hypothèses).
  const o5 = await commande(b1!.id, 'shipped', AVANT, 10_000, l2.id);
  await expediee(o5.id, le(4, 14));
  await commande(b1!.id, 'preparing', AVANT, 10_000, l3.id);
});

afterAll(async () => {
  await base?.arreter();
});

describe('F11.7 — les quatre mesures, jeu de référence', () => {
  it('1 · ventes annoncées jamais conclues : 2 sur 3 en direct, 1 sur 2 hors direct', async () => {
    const m = await exploitation.mesures.mesurer(base.prisma, DEPUIS, JUSQUA);
    expect(m.ventesNonConclues).toEqual({
      total: { part: 3, sur: 5 },
      direct: { part: 2, sur: 3 },
      horsDirect: { part: 1, sur: 2 },
    });
  });

  it('2 · temps administratif : (60 + 180) min pour 3 h de direct = 80 min par heure', async () => {
    const m = await exploitation.mesures.mesurer(base.prisma, DEPUIS, JUSQUA);
    expect(m.tempsAdministratif).toEqual({ directs: 2, enCours: 1, minutesParHeure: 80 });
  });

  it('3 · abandons au paiement : 1 acheteuse sur 3, celle en cours de paiement exclue', async () => {
    const m = await exploitation.mesures.mesurer(base.prisma, DEPUIS, JUSQUA);
    expect(m.abandonsPaiement).toEqual({ part: 1, sur: 3 });
  });

  it('4 · stock immobilisé : 2 réservations échues, 30 000 Ar', async () => {
    const m = await exploitation.mesures.mesurer(base.prisma, DEPUIS, JUSQUA);
    expect(m.stockImmobilise).toEqual({ reservations: 2, valeur: 30_000 });
  });

  it('hypothèses : 2 commandes payées, panier 15 000 Ar, 1/3 du CA hors direct, 1 signalement', async () => {
    const m = await exploitation.mesures.mesurer(base.prisma, DEPUIS, JUSQUA);
    expect(m.hypotheses).toEqual({
      commandesPayees: 2,
      panierMoyen: 15_000,
      partHorsDirect: { part: 10_000, sur: 30_000 },
      signalements: { part: 1, sur: 2 },
    });
  });

  it('une période vide rend des zéros et des « pas de valeur », jamais une erreur', async () => {
    const m = await exploitation.mesures.mesurer(
      base.prisma,
      new Date('2031-01-01T00:00:00Z'),
      new Date('2031-01-08T00:00:00Z'),
    );
    expect(m.ventesNonConclues.total).toEqual({ part: 0, sur: 0 });
    expect(m.tempsAdministratif).toEqual({ directs: 0, enCours: 0, minutesParHeure: null });
    expect(m.abandonsPaiement).toEqual({ part: 0, sur: 0 });
    expect(m.stockImmobilise).toEqual({ reservations: 0, valeur: 0 });
    expect(m.hypotheses.panierMoyen).toBeNull();
  });

  it('chaque mesure porte sa définition écrite (R-O2)', () => {
    for (const d of Object.values(exploitation.mesures.DEFINITIONS)) {
      expect(d.titre.length).toBeGreaterThan(0);
      expect(d.definition.length).toBeGreaterThan(40);
    }
  });
});
