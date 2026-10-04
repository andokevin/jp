/** F0.3 — password_recovery_request : déclarations, décision, une ouverte par compte, gel */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;
let n = 0;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

const numero = () => {
  n += 1;
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let s = '';
  let x = Date.now() + n * 7919;
  for (let i = 0; i < 8; i += 1) {
    s += alpha[x % 32];
    x = Math.floor(x / 32) + n;
  }
  return `REC-${s}`;
};

async function compte(): Promise<string> {
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO app_user (id, email) VALUES (gen_random_uuid(), $1) RETURNING id`,
    [`r-${crypto.randomUUID()}@jp.mg`],
  );
  return rows[0]!.id;
}

function demande(cible: string | null, etat = 'pending', extra: Record<string, unknown> = {}) {
  const champs = {
    id: crypto.randomUUID(),
    number: numero(),
    target_user_id: cible,
    old_email: `a-${crypto.randomUUID()}@jp.mg`,
    new_email: `b-${crypto.randomUUID()}@jp.mg`,
    state: etat,
    declared_first_name: 'Hanta',
    answer_at: new Date(),
    ...extra,
  };
  const cles = Object.keys(champs);
  return base.appli.query(
    `INSERT INTO password_recovery_request (${cles.join(', ')})
     VALUES (${cles.map((_, i) => `$${i + 1}`).join(', ')})`,
    Object.values(champs),
  );
}

describe('F0.3 — password_recovery_request', () => {
  it('RR-2 — une demande sans compte visé s’enregistre', async () => {
    await demande(null);
  });

  it.each([
    [{ number: 'REC-abc' }],
    [{ declared_amount: 0 }],
    [{ score: 7 }],
    [{ state: 'rejected' }],
    [{ state: 'confirmed' }],
  ])('refuse une ligne incohérente : %j', async (extra) => {
    await expect(demande(null, 'pending', extra)).rejects.toMatchObject({ code: '23514' });
  });

  it('les deux adresses doivent différer', async () => {
    await expect(
      demande(null, 'pending', { old_email: 'x@jp.mg', new_email: 'x@jp.mg' }),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('RR-5 — une seule demande ouverte par compte ; une refusée n’en empêche pas une autre', async () => {
    const c = await compte();
    await demande(c, 'pending');
    await expect(demande(c, 'accepted')).rejects.toMatchObject({ code: '23505' });
    await demande(c, 'rejected', { decision_reason: 'non' });
  });

  it('confirmée a une seule forme : l’état et la date', async () => {
    await demande(null, 'confirmed', { confirmed_at: new Date() });
  });
});

describe('F0.3 — RR-8, le gel du numéro mobile money', () => {
  async function boutique(proprietaire: string) {
    const { rows } = await base.appli.query<{ id: string }>(
      `INSERT INTO shop (id, user_id, name, slug, mobile_money_msisdn)
       VALUES (gen_random_uuid(), $1, 'B', $2, '+261340000001') RETURNING id`,
      [proprietaire, `s-${crypto.randomUUID()}`],
    );
    return rows[0]!.id;
  }

  it('demande ouverte : le numéro ne change pas — même pour le propriétaire de la base', async () => {
    const c = await compte();
    const b = await boutique(c);
    await demande(c, 'pending');
    for (const client of [base.appli, base.proprietaire]) {
      await expect(
        client.query(`UPDATE shop SET mobile_money_msisdn = '+261340000002' WHERE id = $1`, [b]),
      ).rejects.toMatchObject({ code: '23514' });
    }
    // Le reste de la boutique se modifie.
    await base.appli.query(`UPDATE shop SET name = 'Autre' WHERE id = $1`, [b]);
  });

  it('le gel ne se contourne pas en changeant de propriétaire', async () => {
    const [c, autre] = [await compte(), await compte()];
    const b = await boutique(c);
    await demande(c, 'pending');
    await expect(
      base.appli.query(`UPDATE shop SET user_id = $2 WHERE id = $1`, [b, autre]),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('mettre le numéro à NULL reste permis (anonymisation, F0.11)', async () => {
    const c = await compte();
    const b = await boutique(c);
    await demande(c, 'pending');
    await base.appli.query(`UPDATE shop SET mobile_money_msisdn = NULL WHERE id = $1`, [b]);
  });

  it('demande refusée : le numéro se change de nouveau', async () => {
    const c = await compte();
    const b = await boutique(c);
    await demande(c, 'rejected', { decision_reason: 'non' });
    await base.appli.query(`UPDATE shop SET mobile_money_msisdn = '+261340000003' WHERE id = $1`, [
      b,
    ]);
  });
});
