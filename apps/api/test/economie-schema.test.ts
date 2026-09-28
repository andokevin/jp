/** F0.9 — app_user.data_saver : désactivé par défaut, une seule forme */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

describe('F0.9 — app_user.data_saver', () => {
  it('un compte neuf n’est pas en économie de données', async () => {
    const { rows } = await base.appli.query<{ data_saver: boolean }>(
      `INSERT INTO app_user (id, email) VALUES (gen_random_uuid(), $1) RETURNING data_saver`,
      [`e-${crypto.randomUUID()}@jp.mg`],
    );
    expect(rows[0]!.data_saver).toBe(false);
  });

  it('NULL est refusé : « désactivé » n’a qu’une forme', async () => {
    await expect(
      base.appli.query(
        `INSERT INTO app_user (id, email, data_saver) VALUES (gen_random_uuid(), $1, NULL)`,
        [`e-${crypto.randomUUID()}@jp.mg`],
      ),
    ).rejects.toMatchObject({ code: '23502' });
  });
});
