/** F3.10 — les effets d'une expiration (docs/specs/F3.10-expiration.md). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { reservations } from '../src/modules/stock/index.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

async function uneVariante(stock: number) {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('vexp') } });
  const s = await base.prisma.shop.create({
    data: {
      userId: u.id,
      name: 'B',
      slug: `exp-${crypto.randomUUID()}`,
      verificationStatus: 'verified',
      mobileMoneyMsisdn: '0340000001',
    },
  });
  const a = await base.prisma.article.create({
    data: {
      shopId: s.id,
      universeKey: 'mode',
      name: 'Robe wax',
      priceAriary: 1000,
      status: 'online',
      publishedAt: new Date(),
    },
  });
  const v = await base.prisma.variant.create({ data: { articleId: a.id, stockQuantity: stock } });
  return { article: a, variant: v };
}

async function acheteuse() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('aexp') } });
  return { u, porteur: { userId: u.id } as const };
}

const t0 = new Date('2026-10-01T10:00:00Z');
const apres = new Date(t0.getTime() + 1801_000);

describe('F3.10 — expiration', () => {
  it('RX-1 — la notification porte l’article, la variante et la quantité (« Reprendre »)', async () => {
    const { article, variant } = await uneVariante(3);
    const a = await acheteuse();
    const r = await reservations.reserver(
      base.prisma,
      a.porteur,
      { variantId: variant.id, quantity: 2, origin: 'catalogue' },
      t0,
    );
    await reservations.expirerEchues(base.prisma, apres);
    const [n] = await base.prisma.notification.findMany({
      where: { recipientId: a.u.id, type: 'reservation.expiree' },
    });
    expect(n?.data).toEqual({
      reservationId: r.reservation.id,
      articleId: article.id,
      variantId: variant.id,
      quantity: 2,
    });
  });

  it('RX-2 — le travail et la lecture en même temps : une seule expiration, une seule notification', async () => {
    const { variant } = await uneVariante(1);
    const a = await acheteuse();
    const r = await reservations.reserver(
      base.prisma,
      a.porteur,
      { variantId: variant.id, quantity: 1, origin: 'catalogue' },
      t0,
    );
    await Promise.all([
      reservations.expirerEchues(base.prisma, apres),
      reservations.lire(base.prisma, a.porteur, r.reservation.id, apres),
      reservations.lire(base.prisma, a.porteur, r.reservation.id, apres),
    ]);
    const n = await base.prisma.notification.count({
      where: { recipientId: a.u.id, type: 'reservation.expiree' },
    });
    expect(n).toBe(1);
    const v = await base.prisma.variant.findUniqueOrThrow({ where: { id: variant.id } });
    expect(v.reservedQuantity).toBe(0);
  });

  it('RX-3 — le stock physique ne bouge pas : aucun mouvement, la somme reste le stock', async () => {
    const { variant } = await uneVariante(2);
    const a = await acheteuse();
    await reservations.reserver(
      base.prisma,
      a.porteur,
      { variantId: variant.id, quantity: 2, origin: 'catalogue' },
      t0,
    );
    await reservations.expirerEchues(base.prisma, apres);
    const v = await base.prisma.variant.findUniqueOrThrow({ where: { id: variant.id } });
    expect([v.stockQuantity, v.reservedQuantity]).toEqual([2, 0]);
    expect(await base.prisma.stockMovement.count({ where: { variantId: variant.id } })).toBe(0);
  });

  it('RX-4 — le suivant en file est servi et prévenu, avec de quoi ouvrir la fiche', async () => {
    const { article, variant } = await uneVariante(1);
    const a = await acheteuse();
    const b = await acheteuse();
    await reservations.reserver(
      base.prisma,
      a.porteur,
      { variantId: variant.id, quantity: 1, origin: 'catalogue' },
      t0,
    );
    const rb = await reservations.reserver(
      base.prisma,
      b.porteur,
      { variantId: variant.id, quantity: 1, origin: 'catalogue' },
      t0,
    );
    expect(rb.issue).toBe('enFile');
    await reservations.expirerEchues(base.prisma, apres);
    const [n] = await base.prisma.notification.findMany({
      where: { recipientId: b.u.id, type: 'reservation.servie' },
    });
    expect(n?.data).toMatchObject({ reservationId: rb.reservation.id, articleId: article.id });
  });

  it('RX-5 — reprendre après l’expiration : une nouvelle réservation, active', async () => {
    const { variant } = await uneVariante(1);
    const a = await acheteuse();
    const r1 = await reservations.reserver(
      base.prisma,
      a.porteur,
      { variantId: variant.id, quantity: 1, origin: 'catalogue' },
      t0,
    );
    await reservations.expirerEchues(base.prisma, apres);
    const r2 = await reservations.reserver(
      base.prisma,
      a.porteur,
      { variantId: variant.id, quantity: 1, origin: 'catalogue' },
      apres,
    );
    expect(r2.issue).toBe('creee');
    expect(r2.reservation.id).not.toBe(r1.reservation.id);
    expect(r2.reservation.status).toBe('active');
  });
});
