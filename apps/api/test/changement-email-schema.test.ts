/** F0.15 — email_change_request : une ouverte par compte, bascule complète, gel du numéro */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

async function compte(): Promise<{ id: string; email: string }> {
  const email = `c-${crypto.randomUUID()}@jp.mg`;
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO app_user (id, email) VALUES (gen_random_uuid(), $1) RETURNING id`,
    [email],
  );
  return { id: rows[0]!.id, email };
}

function demande(
  u: { id: string; email: string },
  step = 'requested',
  extra: Record<string, unknown> = {},
) {
  const champs = {
    id: crypto.randomUUID(),
    user_id: u.id,
    old_email: u.email,
    step,
    expires_at: new Date(Date.now() + 30 * 60_000),
    ...extra,
  };
  const cles = Object.keys(champs);
  return base.appli.query(
    `INSERT INTO email_change_request (${cles.join(', ')})
     VALUES (${cles.map((_, i) => `$${i + 1}`).join(', ')})`,
    Object.values(champs),
  );
}

const bascule = (jours = 7) => ({
  new_email: `n-${crypto.randomUUID()}@jp.mg`,
  completed_at: new Date(),
  contest_token_hash: crypto.randomUUID(),
  contest_expires_at: new Date(Date.now() + jours * 86_400_000),
});

describe('F0.15 — email_change_request', () => {
  it('D2 — une demande naît au premier pas, sans nouvelle adresse', async () => {
    await demande(await compte());
  });

  it('RE-4 — une seule demande ouverte par compte ; une abandonnée n’en empêche pas une autre', async () => {
    const u = await compte();
    await demande(u, 'requested');
    await expect(demande(u, 'old_verified')).rejects.toMatchObject({ code: '23505' });
    const v = await compte();
    await demande(v, 'abandoned');
    await demande(v, 'requested');
  });

  it.each([
    ['la même adresse', (u: { email: string }) => ({ new_email: u.email })],
    ['une bascule sans lien de contestation', () => ({ ...bascule(), contest_token_hash: null })],
  ])('refuse %s', async (_, extra) => {
    const u = await compte();
    const step = _ === 'la même adresse' ? 'old_verified' : 'completed';
    await expect(demande(u, step, extra(u))).rejects.toMatchObject({ code: '23514' });
  });

  it('une contestation est datée, et seulement elle', async () => {
    const u = await compte();
    await expect(demande(u, 'contested', bascule())).rejects.toMatchObject({ code: '23514' });
    await demande(u, 'contested', { ...bascule(), contested_at: new Date() });
  });

  describe('RE-6 — le numéro mobile money', () => {
    async function boutique(userId: string): Promise<string> {
      const { rows } = await base.appli.query<{ id: string }>(
        `INSERT INTO shop (id, user_id, name, slug, mobile_money_msisdn)
         VALUES (gen_random_uuid(), $1, 'B', $2, '+261340000001') RETURNING id`,
        [userId, `s-${crypto.randomUUID()}`],
      );
      return rows[0]!.id;
    }
    const changerNumero = (shopId: string) =>
      base.appli.query(`UPDATE shop SET mobile_money_msisdn = '+261340000002' WHERE id = $1`, [
        shopId,
      ]);

    it('est gelé pendant les sept jours qui suivent une bascule', async () => {
      const u = await compte();
      const shop = await boutique(u.id);
      await demande(u, 'completed', bascule());
      await expect(changerNumero(shop)).rejects.toMatchObject({ code: '23514' });
    });

    it('se change de nouveau après la fenêtre, ou après une contestation', async () => {
      const u = await compte();
      const shop = await boutique(u.id);
      await demande(u, 'completed', { ...bascule(), contest_expires_at: new Date(Date.now() - 1) });
      await changerNumero(shop);

      const v = await compte();
      const shopV = await boutique(v.id);
      await demande(v, 'contested', { ...bascule(), contested_at: new Date() });
      await changerNumero(shopV);
    });

    it('le gel de la récupération (F0.3) tient toujours', async () => {
      const u = await compte();
      const shop = await boutique(u.id);
      await base.appli.query(
        `INSERT INTO password_recovery_request
           (id, number, target_user_id, old_email, new_email, state, declared_first_name, answer_at)
         VALUES (gen_random_uuid(), 'REC-QQQQQQQQ', $1, $2, $3, 'pending', 'X', now())`,
        [u.id, u.email, `x-${crypto.randomUUID()}@jp.mg`],
      );
      await expect(changerNumero(shop)).rejects.toMatchObject({ code: '23514' });
    });
  });
});
