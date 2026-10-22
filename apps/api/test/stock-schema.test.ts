/** F1.6 — variant.low_stock_alerted_at, seuil borné, index du balayage (issue #48). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

const CHECK = '23514';

async function variante(): Promise<string> {
  const { rows: u } = await base.appli.query<{ id: string }>(
    `INSERT INTO app_user (id, email) VALUES (gen_random_uuid(), $1) RETURNING id`,
    [`st-${crypto.randomUUID()}@jp.mg`],
  );
  const { rows: s } = await base.appli.query<{ id: string }>(
    `INSERT INTO shop (id, user_id, name, slug, updated_at)
     VALUES (gen_random_uuid(), $1, 'B', $2, now()) RETURNING id`,
    [u[0]!.id, `s-${crypto.randomUUID()}`],
  );
  const { rows: a } = await base.appli.query<{ id: string }>(
    `INSERT INTO article (id, shop_id, universe_key, name, price_ariary, updated_at)
     VALUES (gen_random_uuid(), $1, 'mode', 'Robe', 1000, now()) RETURNING id`,
    [s[0]!.id],
  );
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO variant (id, article_id, updated_at) VALUES (gen_random_uuid(), $1, now()) RETURNING id`,
    [a[0]!.id],
  );
  return rows[0]!.id;
}

describe('F1.6 — le seuil et la marque d’alerte (RS-6, D3)', () => {
  it('le seuil va de 0 à 9 999', async () => {
    const v = await variante();
    await base.appli.query(`UPDATE variant SET alert_threshold = 9999 WHERE id = $1`, [v]);
    await expect(
      base.appli.query(`UPDATE variant SET alert_threshold = -1 WHERE id = $1`, [v]),
    ).rejects.toMatchObject({ code: CHECK });
    await expect(
      base.appli.query(`UPDATE variant SET alert_threshold = 10000 WHERE id = $1`, [v]),
    ).rejects.toMatchObject({ code: CHECK });
  });

  it('la marque se pose et se lève par l’application', async () => {
    const v = await variante();
    await base.appli.query(`UPDATE variant SET low_stock_alerted_at = now() WHERE id = $1`, [v]);
    await base.appli.query(`UPDATE variant SET low_stock_alerted_at = NULL WHERE id = $1`, [v]);
  });
});

describe('F1.6 — D4, les index partiels du balayage', () => {
  it('existent avec leur prédicat', async () => {
    const { rows } = await base.appli.query<{ indexname: string; indexdef: string }>(
      `SELECT indexname, indexdef FROM pg_indexes
        WHERE tablename = 'variant' AND indexname IN ('variant_a_alerter_idx', 'variant_alerte_posee_idx')
        ORDER BY indexname`,
    );
    expect(rows.map((r) => r.indexname)).toEqual([
      'variant_a_alerter_idx',
      'variant_alerte_posee_idx',
    ]);
    expect(rows[0]!.indexdef).toContain('low_stock_alerted_at IS NULL');
    expect(rows[0]!.indexdef).toContain('archived_at IS NULL');
  });
});
