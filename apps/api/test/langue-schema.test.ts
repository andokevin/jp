/**
 * F0.8 — le défaut de la langue du compte
 *
 * Une ligne créée sans langue — ce que ferait une inscription par un
 * prestataire externe qui n'en fournit pas — est en malgache (RL-2). Et le
 * changement de défaut n'a rien réécrit.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

describe('F0.8 — app_user.language', () => {
  it('un compte créé sans langue est en malgache', async () => {
    const { rows } = await base.appli.query<{ language: string }>(
      `INSERT INTO app_user (id, email) VALUES (gen_random_uuid(), $1) RETURNING language::text`,
      [`l-${crypto.randomUUID()}@jp.mg`],
    );
    expect(rows[0]!.language).toBe('mg');
  });

  it('une langue donnée est gardée telle quelle, anglais compris (langue du serveur)', async () => {
    for (const langue of ['fr', 'en']) {
      const { rows } = await base.appli.query<{ language: string }>(
        `INSERT INTO app_user (id, email, language) VALUES (gen_random_uuid(), $1, $2)
         RETURNING language::text`,
        [`l-${crypto.randomUUID()}@jp.mg`, langue],
      );
      expect(rows[0]!.language).toBe(langue);
    }
  });
});
