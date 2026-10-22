/** F1.11 — ce que la base garantit de la vitrine (RV-3, RV-4, D3) */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

const CHECK = { code: '23514' };

async function uneBoutique(slug = `v-${crypto.randomUUID()}`) {
  const u = await base.prisma.user.create({ data: { email: `vs-${crypto.randomUUID()}@jp.mg` } });
  return base.appli.query<{ id: string }>(
    `INSERT INTO shop (id, user_id, name, slug) VALUES (gen_random_uuid(), $1, 'B', $2) RETURNING id`,
    [u.id, slug],
  );
}

describe('F1.11 — la boutique', () => {
  it('D3 — description : 500 caractères permis, 501 refusés', async () => {
    const { rows } = await uneBoutique();
    const id = rows[0]!.id;
    await base.appli.query(`UPDATE shop SET description = $2 WHERE id = $1`, [id, 'é'.repeat(500)]);
    await expect(
      base.appli.query(`UPDATE shop SET description = $2 WHERE id = $1`, [id, 'é'.repeat(501)]),
    ).rejects.toMatchObject(CHECK);
  });

  it('RV-3 — un slug en forme d’uuid est refusé, majuscules comprises', async () => {
    await expect(uneBoutique(crypto.randomUUID())).rejects.toMatchObject(CHECK);
    await expect(uneBoutique(crypto.randomUUID().toUpperCase())).rejects.toMatchObject(CHECK);
    await uneBoutique(`robe-${crypto.randomUUID()}`);
  });
});

describe('F1.11 — la grille', () => {
  it('D4 — l’index partiel de la vitrine existe, sur les seuls articles en ligne', async () => {
    const { rows } = await base.proprietaire.query<{ indexdef: string }>(
      `SELECT indexdef FROM pg_indexes WHERE indexname = 'article_vitrine_idx'`,
    );
    expect(rows[0]?.indexdef).toMatch(/shop_id, published_at DESC, id DESC/);
    expect(rows[0]?.indexdef).toMatch(/status = 'online'/);
  });
});
