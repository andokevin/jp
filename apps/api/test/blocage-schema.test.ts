/** F0.12 — user_block : pas soi-même, pas de réécriture, une liste datée */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

async function compte(): Promise<string> {
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO app_user (id, email) VALUES (gen_random_uuid(), $1) RETURNING id`,
    [`b-${crypto.randomUUID()}@jp.mg`],
  );
  return rows[0]!.id;
}

describe('F0.12 — user_block', () => {
  it('le rôle applicatif pose et retire un blocage', async () => {
    const [a, b] = [await compte(), await compte()];
    await base.appli.query(`INSERT INTO user_block (blocker_id, blocked_id) VALUES ($1, $2)`, [
      a,
      b,
    ]);
    const { rowCount } = await base.appli.query(
      `DELETE FROM user_block WHERE blocker_id = $1 AND blocked_id = $2`,
      [a, b],
    );
    expect(rowCount).toBe(1);
  });

  it('RB-5 — on ne se bloque pas soi-même', async () => {
    const a = await compte();
    await expect(
      base.appli.query(`INSERT INTO user_block (blocker_id, blocked_id) VALUES ($1, $1)`, [a]),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('la même paire deux fois est refusée par la clé primaire', async () => {
    const [a, b] = [await compte(), await compte()];
    await base.appli.query(`INSERT INTO user_block (blocker_id, blocked_id) VALUES ($1, $2)`, [
      a,
      b,
    ]);
    await expect(
      base.appli.query(`INSERT INTO user_block (blocker_id, blocked_id) VALUES ($1, $2)`, [a, b]),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('A bloque B n’empêche pas B de bloquer A : deux lignes, deux choix', async () => {
    const [a, b] = [await compte(), await compte()];
    await base.appli.query(`INSERT INTO user_block (blocker_id, blocked_id) VALUES ($1, $2)`, [
      a,
      b,
    ]);
    await base.appli.query(`INSERT INTO user_block (blocker_id, blocked_id) VALUES ($1, $2)`, [
      b,
      a,
    ]);
  });

  it('D5 — un blocage ne se redate pas : pas d’UPDATE pour jp_app', async () => {
    const [a, b] = [await compte(), await compte()];
    await base.appli.query(`INSERT INTO user_block (blocker_id, blocked_id) VALUES ($1, $2)`, [
      a,
      b,
    ]);
    await expect(
      base.appli.query(`UPDATE user_block SET created_at = now() WHERE blocker_id = $1`, [a]),
    ).rejects.toMatchObject({ code: '42501' });
  });

  it('D3 — l’index de liste existe, trié par date décroissante', async () => {
    // (la précision de la colonne est éprouvée dans blocage-routes.test.ts)
    const { rows } = await base.appli.query<{ indexdef: string }>(
      `SELECT indexdef FROM pg_indexes WHERE indexname = 'user_block_blocker_id_created_at_idx'`,
    );
    expect(rows[0]?.indexdef).toMatch(/\(blocker_id, created_at DESC\)/);
  });
});
