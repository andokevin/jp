/** F1.10 — ce que la base garantit de la réservation (RB1, RR-5, RR-8) */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

async function uneVariante(stock: number) {
  const u = await base.prisma.user.create({ data: { email: `r-${crypto.randomUUID()}@jp.mg` } });
  const s = await base.prisma.shop.create({
    data: { userId: u.id, name: 'B', slug: `r-${crypto.randomUUID()}` },
  });
  const a = await base.prisma.article.create({
    data: { shopId: s.id, universeKey: 'mode', name: 'Robe', priceAriary: 1000 },
  });
  const v = await base.prisma.variant.create({ data: { articleId: a.id, stockQuantity: stock } });
  return { u, v };
}

const reservation = (variantId: string, userId: string, status: string, echeance: Date | null) =>
  base.appli.query(
    `INSERT INTO reservation (id, variant_id, user_id, status, expires_at, updated_at)
     VALUES (gen_random_uuid(), $1, $2, $3::reservation_status, $4, now())`,
    [variantId, userId, status, echeance],
  );

describe('F1.10 — RB1, le dernier filet', () => {
  it('réservé au-delà du stock : refusé par la base, même écrit à la main', async () => {
    const { v } = await uneVariante(1);
    await expect(
      base.appli.query(`UPDATE variant SET reserved_quantity = 2 WHERE id = $1`, [v.id]),
    ).rejects.toMatchObject({ code: '23514' });
    await base.appli.query(`UPDATE variant SET reserved_quantity = 1 WHERE id = $1`, [v.id]);
  });
});

describe('F1.10 — la file et la suspension', () => {
  it('RR-5 — en file sans échéance : permis ; active sans échéance : refusé', async () => {
    const { u, v } = await uneVariante(1);
    await reservation(v.id, u.id, 'queued', null);
    await expect(reservation(v.id, u.id, 'active', null)).rejects.toMatchObject({ code: '23514' });
  });

  it('RR-8 — seule une active se suspend', async () => {
    const { u, v } = await uneVariante(1);
    await reservation(v.id, u.id, 'queued', null);
    await expect(
      base.appli.query(`UPDATE reservation SET suspended_since = now() WHERE variant_id = $1`, [
        v.id,
      ]),
    ).rejects.toMatchObject({ code: '23514' });
  });
});
