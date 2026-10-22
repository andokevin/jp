/** F1.19 (D5) — pas de migration : les index dont la vitrine et le tableau de bord dépendent existent. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

// Par les colonnes, pas par le nom : les noms datent de l'étape française
// (`ligne_commande_…`), une migration de renommage ne doit pas casser ce test.
const indexSur = async (table: string, colonnes: string) => {
  const { rows } = await base.proprietaire.query<{ indexdef: string }>(
    `SELECT indexdef FROM pg_indexes WHERE tablename = $1`,
    [table],
  );
  return rows.some((r) => r.indexdef.includes(`(${colonnes})`));
};

describe('F1.19 — les index en place', () => {
  it('RC-4 — le chiffre par boutique et par date : order_line (shop_id, created_at)', async () => {
    expect(await indexSur('order_line', 'shop_id, created_at')).toBe(true);
  });

  it('RC-1, RC-2 — le direct en cours et le prochain : live_stream (shop_id, scheduled_start_at)', async () => {
    expect(await indexSur('live_stream', 'shop_id, scheduled_start_at')).toBe(true);
  });
});
