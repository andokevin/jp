/** F1.1 — article_photo et stock_movement (issue #37). Spec : docs/specs/F1.1-article.md §3 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

const CLE_ETRANGERE = '23503';
const CHECK = '23514';
const UNICITE = '23505';
const DROIT_REFUSE = '42501';

async function boutique(): Promise<string> {
  const { rows: u } = await base.appli.query<{ id: string }>(
    `INSERT INTO app_user (id, email) VALUES (gen_random_uuid(), $1) RETURNING id`,
    [`a-${crypto.randomUUID()}@jp.mg`],
  );
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO shop (id, user_id, name, slug, updated_at)
     VALUES (gen_random_uuid(), $1, 'B', $2, now()) RETURNING id`,
    [u[0]!.id, `s-${crypto.randomUUID()}`],
  );
  return rows[0]!.id;
}

async function article(shopId: string): Promise<string> {
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO article (id, shop_id, universe_key, name, price_ariary, updated_at)
     VALUES (gen_random_uuid(), $1, 'mode', 'Robe', 1000, now()) RETURNING id`,
    [shopId],
  );
  return rows[0]!.id;
}

const photo = (shopId: string, articleId: string | null, position: number | null) =>
  base.appli.query<{ id: string }>(
    `INSERT INTO article_photo (id, shop_id, article_id, position, storage_key)
     VALUES (gen_random_uuid(), $1, $2, $3, 'k') RETURNING id`,
    [shopId, articleId, position],
  );

describe('F1.1 — article_photo (D3)', () => {
  it('une photo arrive sans article, puis y est rattachée', async () => {
    const s = await boutique();
    const a = await article(s);
    const { rows } = await photo(s, null, null);
    await base.appli.query(`UPDATE article_photo SET article_id = $1, position = 0 WHERE id = $2`, [
      a,
      rows[0]!.id,
    ]);
  });

  it('la photo d’une boutique ne se pose pas sur l’article d’une autre', async () => {
    const [s1, s2] = [await boutique(), await boutique()];
    const a2 = await article(s2);
    await expect(photo(s1, a2, 0)).rejects.toMatchObject({ code: CLE_ETRANGERE });
  });

  it('article et position : les deux, ou aucun', async () => {
    const s = await boutique();
    const a = await article(s);
    await expect(photo(s, a, null)).rejects.toMatchObject({ code: CHECK });
    await expect(photo(s, null, 0)).rejects.toMatchObject({ code: CHECK });
  });

  it('huit positions au plus (0 à 7)', async () => {
    const s = await boutique();
    const a = await article(s);
    await expect(photo(s, a, 8)).rejects.toMatchObject({ code: CHECK });
  });

  it('deux photos à la même place sont refusées à la validation', async () => {
    const s = await boutique();
    const a = await article(s);
    await photo(s, a, 0);
    await expect(photo(s, a, 0)).rejects.toMatchObject({ code: UNICITE });
  });

  it('échanger deux positions passe : l’unicité est vérifiée en fin de transaction', async () => {
    const s = await boutique();
    const a = await article(s);
    const p0 = (await photo(s, a, 0)).rows[0]!.id;
    const p1 = (await photo(s, a, 1)).rows[0]!.id;
    await base.appli.query('BEGIN');
    try {
      await base.appli.query(`UPDATE article_photo SET position = 1 WHERE id = $1`, [p0]);
      await base.appli.query(`UPDATE article_photo SET position = 0 WHERE id = $1`, [p1]);
      await base.appli.query('COMMIT');
    } catch (e) {
      await base.appli.query('ROLLBACK');
      throw e;
    }
  });
});

describe('F1.1 — stock_movement en ajout seul (D6)', () => {
  async function variante(): Promise<string> {
    const a = await article(await boutique());
    const { rows } = await base.appli.query<{ id: string }>(
      `INSERT INTO variant (id, article_id) VALUES (gen_random_uuid(), $1) RETURNING id`,
      [a],
    );
    return rows[0]!.id;
  }

  it('le modèle Prisma vise la bonne table', async () => {
    const v = await variante();
    const m = await base.prisma.stockMovement.create({
      data: { variantId: v, type: 'intake', quantityDelta: 3 },
    });
    expect(m.quantityDelta).toBe(3);
  });

  it('le rôle applicatif ajoute un mouvement, ne le modifie ni ne l’efface', async () => {
    const v = await variante();
    const { rows } = await base.appli.query<{ id: string }>(
      `INSERT INTO stock_movement (id, variant_id, type, quantity_delta)
       VALUES (gen_random_uuid(), $1, 'intake', 2) RETURNING id`,
      [v],
    );
    await expect(
      base.appli.query(`UPDATE stock_movement SET quantity_delta = 5 WHERE id = $1`, [rows[0]!.id]),
    ).rejects.toMatchObject({ code: DROIT_REFUSE });
    await expect(
      base.appli.query(`DELETE FROM stock_movement WHERE id = $1`, [rows[0]!.id]),
    ).rejects.toMatchObject({ code: DROIT_REFUSE });
  });
});
