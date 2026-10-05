/** F0.16 — app_user.phone : un seul format, pas de vérification sans numéro */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

const compte = (phone: string | null, verifie = false) =>
  base.appli.query(
    `INSERT INTO app_user (id, email, phone, phone_verified_at)
     VALUES (gen_random_uuid(), $1, $2, $3)`,
    [`t-${crypto.randomUUID()}@jp.mg`, phone, verifie ? new Date() : null],
  );

describe('F0.16 — app_user.phone', () => {
  it('D1 — le format national mobile passe', async () => {
    await compte('0341234567', true);
    await compte(null);
  });

  it.each([['+261341234567'], ['034 12 345 67'], ['0201234567'], ['034123456']])(
    'refuse %s',
    async (p) => {
      await expect(compte(p)).rejects.toMatchObject({ code: '23514' });
    },
  );

  it('RT-5 — vérifié sans numéro : refusé', async () => {
    await expect(compte(null, true)).rejects.toMatchObject({ code: '23514' });
  });

  it('RT-4 — deux comptes, même numéro : permis', async () => {
    await compte('0331234567');
    await compte('0331234567');
  });
});
