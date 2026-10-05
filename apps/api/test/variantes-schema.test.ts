/** F1.2 — variant.archived_at et ses CHECK (issue #42). Spec : docs/specs/F1.2-variantes.md §3 */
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
const UNICITE = '23505';

async function article(): Promise<string> {
  const { rows: u } = await base.appli.query<{ id: string }>(
    `INSERT INTO app_user (id, email) VALUES (gen_random_uuid(), $1) RETURNING id`,
    [`v-${crypto.randomUUID()}@jp.mg`],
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

const variante = (articleId: string, taille: string, couleur: string, stock = 0) =>
  base.appli.query<{ id: string }>(
    `INSERT INTO variant (id, article_id, taille, couleur, stock_quantity, updated_at)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, now()) RETURNING id`,
    [articleId, taille, couleur, stock],
  );

describe('F1.2 — variant.archived_at (RV-6, D3)', () => {
  it('une variante vide s’archive', async () => {
    const { rows } = await variante(await article(), 'M', 'Bleu');
    await base.appli.query(`UPDATE variant SET archived_at = now() WHERE id = $1`, [rows[0]!.id]);
  });

  it('une variante qui garde du stock ne s’archive pas', async () => {
    const { rows } = await variante(await article(), 'M', 'Bleu', 2);
    await expect(
      base.appli.query(`UPDATE variant SET archived_at = now() WHERE id = $1`, [rows[0]!.id]),
    ).rejects.toMatchObject({ code: CHECK });
  });

  it('une variante archivée ne reprend pas de stock sans être réactivée', async () => {
    const { rows } = await variante(await article(), 'L', '');
    await base.appli.query(`UPDATE variant SET archived_at = now() WHERE id = $1`, [rows[0]!.id]);
    await expect(
      base.appli.query(`UPDATE variant SET stock_quantity = 1 WHERE id = $1`, [rows[0]!.id]),
    ).rejects.toMatchObject({ code: CHECK });
  });

  it('une archivée garde sa place dans l’unicité : on la réactive, on ne la recrée pas', async () => {
    const a = await article();
    const { rows } = await variante(a, 'S', 'Noir');
    await base.appli.query(`UPDATE variant SET archived_at = now() WHERE id = $1`, [rows[0]!.id]);
    await expect(variante(a, 'S', 'Noir')).rejects.toMatchObject({ code: UNICITE });
  });
});

describe('F1.2 — bornes de taille et de couleur (RV-1)', () => {
  it('une taille vide est refusée : sans taille, c’est taille_unique', async () => {
    await expect(variante(await article(), '', 'Bleu')).rejects.toMatchObject({ code: CHECK });
  });

  it('une taille de plus de 20 caractères est refusée', async () => {
    await expect(variante(await article(), 'T'.repeat(21), '')).rejects.toMatchObject({
      code: CHECK,
    });
  });

  it('une couleur de plus de 30 caractères est refusée ; vide, elle passe', async () => {
    const a = await article();
    await variante(a, 'M', '');
    await expect(variante(a, 'L', 'c'.repeat(31))).rejects.toMatchObject({ code: CHECK });
  });
});
