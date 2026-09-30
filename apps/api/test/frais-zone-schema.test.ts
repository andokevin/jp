/** F3.5 — ce que la base garantit des zones et des tarifs (RZ-1, RZ-3, D1, D2) */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { shipping } from '@jp/contracts';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

async function uneBoutique() {
  const u = await base.prisma.user.create({ data: { email: `fz-${crypto.randomUUID()}@jp.mg` } });
  return base.prisma.shop.create({
    data: { userId: u.id, name: 'B', slug: `fz-${crypto.randomUUID()}` },
  });
}

describe('F3.5 — les zones semées', () => {
  it('le seed a écrit les zones du contrat, quartiers normalisés', async () => {
    const { rows } = await base.appli.query<{
      id: string;
      neighborhoods: string[];
      is_fallback: boolean;
    }>(`SELECT id, neighborhoods, is_fallback FROM delivery_zone ORDER BY position`);
    expect(rows.map((r) => r.id)).toEqual(shipping.ZONES_LIVRAISON.map((z) => z.id));
    expect(rows[0]!.neighborhoods).toEqual(
      shipping.ZONES_LIVRAISON[0].quartiers.map(shipping.normaliserQuartier),
    );
    expect(rows.filter((r) => r.is_fallback)).toHaveLength(1);
  });

  it('jp_app ne peut ni écrire ni effacer une zone (D1)', async () => {
    for (const sql of [
      `INSERT INTO delivery_zone (id, name, neighborhoods) VALUES (gen_random_uuid(), 'X', '[]')`,
      `UPDATE delivery_zone SET name = 'X' WHERE false`,
      `DELETE FROM delivery_zone WHERE false`,
    ]) {
      await expect(base.appli.query(sql)).rejects.toMatchObject({ code: '42501' });
    }
  });

  it('un second repli, une liste qui n’est pas un tableau de chaînes : refusés', async () => {
    await expect(
      base.proprietaire.query(
        `INSERT INTO delivery_zone (id, name, neighborhoods, is_fallback)
         VALUES (gen_random_uuid(), 'Repli 2', '[]', true)`,
      ),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      base.proprietaire.query(
        `INSERT INTO delivery_zone (id, name, neighborhoods) VALUES (gen_random_uuid(), 'X', '{}')`,
      ),
    ).rejects.toMatchObject({ code: '23514' });
    // Revue — un tableau, et de chaînes.
    await expect(
      base.proprietaire.query(
        `INSERT INTO delivery_zone (id, name, neighborhoods) VALUES (gen_random_uuid(), 'X', '["a", 1]')`,
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });
});

describe('F3.5 — le tarif', () => {
  it.each([
    [0, true],
    [500_000, true],
    [-1, false],
    [500_001, false],
  ])('%i Ar : %s', async (montant, accepte) => {
    const s = await uneBoutique();
    const inserer = base.appli.query(
      `INSERT INTO delivery_rate (shop_id, zone_id, amount) VALUES ($1, $2, $3)`,
      [s.id, shipping.ZONES_LIVRAISON[0].id, montant],
    );
    if (accepte) await expect(inserer).resolves.toBeDefined();
    else await expect(inserer).rejects.toMatchObject({ code: '23514' });
  });
});
