/** F1.7 — published_at, « épuisé » jamais écrit, catégories de référence (issue #53). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { category } from '@jp/contracts';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

const CHECK = '23514';
const CLE_ETRANGERE = '23503';

async function article(): Promise<string> {
  const { rows: u } = await base.appli.query<{ id: string }>(
    `INSERT INTO app_user (id, email) VALUES (gen_random_uuid(), $1) RETURNING id`,
    [`et-${crypto.randomUUID()}@jp.mg`],
  );
  const { rows: s } = await base.appli.query<{ id: string }>(
    `INSERT INTO shop (id, user_id, name, slug, updated_at)
     VALUES (gen_random_uuid(), $1, 'B', $2, now()) RETURNING id`,
    [u[0]!.id, `s-${crypto.randomUUID()}`],
  );
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO article (id, shop_id, universe_key, name, price_ariary, updated_at)
     VALUES (gen_random_uuid(), $1, 'mode', 'Robe', 1000, now()) RETURNING id`,
    [s[0]!.id],
  );
  return rows[0]!.id;
}

describe('F1.7 — D3, la date de première mise en ligne', () => {
  it('publié ⇒ daté', async () => {
    const a = await article();
    await expect(
      base.appli.query(`UPDATE article SET status = 'online' WHERE id = $1`, [a]),
    ).rejects.toMatchObject({ code: CHECK });
    await base.appli.query(
      `UPDATE article SET status = 'online', published_at = now() WHERE id = $1`,
      [a],
    );
  });

  it('une date posée ne se réécrit pas, même en repassant en brouillon', async () => {
    const a = await article();
    await base.appli.query(
      `UPDATE article SET status = 'online', published_at = now() WHERE id = $1`,
      [a],
    );
    await base.appli.query(`UPDATE article SET status = 'draft' WHERE id = $1`, [a]);
    await expect(
      base.appli.query(`UPDATE article SET published_at = now() + interval '1 day' WHERE id = $1`, [
        a,
      ]),
    ).rejects.toMatchObject({ code: CHECK });
    await expect(
      base.appli.query(`UPDATE article SET published_at = NULL WHERE id = $1`, [a]),
    ).rejects.toMatchObject({ code: CHECK });
  });
});

describe('F1.7 — D2, « épuisé » n’est jamais écrit', () => {
  it('sold_out est refusé', async () => {
    const a = await article();
    await expect(
      base.appli.query(
        `UPDATE article SET status = 'sold_out', published_at = now() WHERE id = $1`,
        [a],
      ),
    ).rejects.toMatchObject({ code: CHECK });
  });
});

describe('F1.7 — D4, les catégories de référence', () => {
  it('le seed a écrit toute la liste du contrat, avec univers et malgache', async () => {
    const { rows } = await base.appli.query<{ id: string; universe_key: string; name_mg: string }>(
      `SELECT id, universe_key, name_mg FROM category ORDER BY id`,
    );
    expect(rows).toHaveLength(category.CATEGORIES.length);
    const robes = rows.find((r) => r.id === '01920000-0000-7000-8000-000000000102');
    expect(robes).toMatchObject({ universe_key: 'mode', name_mg: 'Rôba' });
  });

  it('une catégorie d’un univers inconnu est refusée', async () => {
    await expect(
      base.appli.query(
        `INSERT INTO category (id, universe_key, name_fr, name_mg, name_en)
         VALUES (gen_random_uuid(), 'nulle-part', 'X', 'X', 'X')`,
      ),
    ).rejects.toMatchObject({ code: CLE_ETRANGERE });
  });
});
