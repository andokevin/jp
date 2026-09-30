/** F1.15 — ce que la base garantit de l'achat immédiat (RA-2) */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

describe('F1.15 — l’achat depuis la fiche', () => {
  it('RA-2 — actif par défaut, jamais nul', async () => {
    const u = await base.prisma.user.create({ data: { email: `as-${crypto.randomUUID()}@jp.mg` } });
    const s = await base.prisma.shop.create({
      data: { userId: u.id, name: 'B', slug: `as-${crypto.randomUUID()}` },
    });
    const { rows } = await base.appli.query<{ id: string; direct_purchase_enabled: boolean }>(
      `INSERT INTO article (id, shop_id, universe_key, name, price_ariary, updated_at)
       VALUES (gen_random_uuid(), $1, 'mode', 'Robe', 1000, now())
       RETURNING id, direct_purchase_enabled`,
      [s.id],
    );
    expect(rows[0]?.direct_purchase_enabled).toBe(true);
    await expect(
      base.appli.query(`UPDATE article SET direct_purchase_enabled = NULL WHERE id = $1`, [
        rows[0]!.id,
      ]),
    ).rejects.toMatchObject({ code: '23502' });
  });
});
