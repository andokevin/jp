/** F0.10 — guest_session : la cible de reservation.guest_session_id */
import { createHash, randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

const CHECK = '23514';
const DOUBLON = '23505';
const CLE_ETRANGERE = '23503';
/**
 * `ON DELETE RESTRICT` lève `restrict_violation` (23001), et non 23503 : la
 * contrainte est vérifiée tout de suite, pas en fin d'instruction. Recevoir
 * 23001 prouve que c'est bien RESTRICT qui est posé (voir `socle.test.ts`).
 */
const SUPPRESSION_RESTREINTE = '23001';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

const empreinte = () => createHash('sha256').update(randomBytes(32)).digest('hex');

async function session(hash = empreinte()): Promise<string> {
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO guest_session (id, token_hash, expires_at)
     VALUES (gen_random_uuid(), $1, now() + interval '1 day') RETURNING id`,
    [hash],
  );
  return rows[0]!.id;
}

async function variante(): Promise<string> {
  const u = await base.appli.query<{ id: string }>(
    `INSERT INTO app_user (id, email) VALUES (gen_random_uuid(), $1) RETURNING id`,
    [`v-${crypto.randomUUID()}@jp.mg`],
  );
  const b = await base.appli.query<{ id: string }>(
    `INSERT INTO shop (id, user_id, name, slug) VALUES (gen_random_uuid(), $1, 'B', $2) RETURNING id`,
    [u.rows[0]!.id, `s-${crypto.randomUUID()}`],
  );
  const a = await base.appli.query<{ id: string }>(
    `INSERT INTO article (id, shop_id, universe_key, name, price_ariary)
     VALUES (gen_random_uuid(), $1, 'mode', 'Robe', 50000) RETURNING id`,
    [b.rows[0]!.id],
  );
  const v = await base.appli.query<{ id: string }>(
    `INSERT INTO variant (id, article_id, stock_quantity) VALUES (gen_random_uuid(), $1, 3) RETURNING id`,
    [a.rows[0]!.id],
  );
  return v.rows[0]!.id;
}

describe('F0.10 — guest_session', () => {
  it('le rôle applicatif crée et relit une session invitée', async () => {
    const id = await session();
    const { rows } = await base.appli.query<{ attached_at: Date | null }>(
      `SELECT attached_at FROM guest_session WHERE id = $1`,
      [id],
    );
    expect(rows[0]!.attached_at).toBeNull();
  });

  it('un jeton en clair à la place de l’empreinte est refusé', async () => {
    await expect(session(randomBytes(32).toString('base64url'))).rejects.toMatchObject({
      code: CHECK,
    });
  });

  it('deux sessions ne partagent pas une empreinte', async () => {
    const hash = empreinte();
    await session(hash);
    await expect(session(hash)).rejects.toMatchObject({ code: DOUBLON });
  });

  it('une session qui expire avant d’être née est refusée', async () => {
    await expect(
      base.appli.query(
        `INSERT INTO guest_session (id, token_hash, expires_at)
         VALUES (gen_random_uuid(), $1, now() - interval '1 second')`,
        [empreinte()],
      ),
    ).rejects.toMatchObject({ code: CHECK });
  });

  it('le rôle applicatif ne peut ni prolonger ni réécrire une session', async () => {
    const id = await session();
    for (const colonne of [
      "expires_at = now() + interval '30 days'",
      `token_hash = '${empreinte()}'`,
    ]) {
      await expect(
        base.appli.query(`UPDATE guest_session SET ${colonne} WHERE id = $1`, [id]),
      ).rejects.toMatchObject({ code: '42501' });
    }
  });

  it('« rattachée » n’a qu’une forme : le compte ET la date', async () => {
    const id = await session();
    await expect(
      base.appli.query(`UPDATE guest_session SET attached_at = now() WHERE id = $1`, [id]),
    ).rejects.toMatchObject({ code: CHECK });
  });
});

describe('F0.10 — reservation.guest_session_id désigne une session réelle', () => {
  it('un identifiant inventé est refusé', async () => {
    await expect(
      base.appli.query(
        `INSERT INTO reservation (id, variant_id, guest_session_id, expires_at)
         VALUES (gen_random_uuid(), $1, gen_random_uuid(), now() + interval '30 minutes')`,
        [await variante()],
      ),
    ).rejects.toMatchObject({ code: CLE_ETRANGERE });
  });

  it('une réservation invitée se pose sur une session existante', async () => {
    const id = await session();
    const { rows } = await base.appli.query<{ user_id: string | null }>(
      `INSERT INTO reservation (id, variant_id, guest_session_id, expires_at)
       VALUES (gen_random_uuid(), $1, $2, now() + interval '30 minutes') RETURNING user_id`,
      [await variante(), id],
    );
    expect(rows[0]!.user_id).toBeNull();
  });

  it('une session qui porte une réservation ne se supprime pas', async () => {
    const id = await session();
    await base.appli.query(
      `INSERT INTO reservation (id, variant_id, guest_session_id, expires_at)
       VALUES (gen_random_uuid(), $1, $2, now() + interval '30 minutes')`,
      [await variante(), id],
    );
    await expect(
      base.appli.query(`DELETE FROM guest_session WHERE id = $1`, [id]),
    ).rejects.toMatchObject({ code: SUPPRESSION_RESTREINTE });
  });
});
