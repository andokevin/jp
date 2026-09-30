/** F1.18 — ce que la base garantit des mesures (RF-3, D3) */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

async function unArticle() {
  const u = await base.prisma.user.create({ data: { email: `fe-${crypto.randomUUID()}@jp.mg` } });
  const s = await base.prisma.shop.create({
    data: { userId: u.id, name: 'B', slug: `fe-${crypto.randomUUID()}` },
  });
  return base.prisma.article.create({
    data: { shopId: s.id, universeKey: 'mode', name: 'Robe', priceAriary: 1000 },
  });
}

const ecrire = (id: string, mesures: unknown) =>
  base.appli.query<{ has_measurements: boolean }>(
    `UPDATE article SET measurements = $2::jsonb WHERE id = $1 RETURNING has_measurements`,
    [id, mesures === null ? null : JSON.stringify(mesures)],
  );

describe('F1.18 — « mesuré » tenu par la base (RF-3)', () => {
  it('vrai avec un point, faux sans ; une écriture à la main ne le force pas', async () => {
    const a = await unArticle();
    expect((await ecrire(a.id, { chest: 92 })).rows[0]?.has_measurements).toBe(true);
    expect((await ecrire(a.id, {})).rows[0]?.has_measurements).toBe(false);
    expect((await ecrire(a.id, null)).rows[0]?.has_measurements).toBe(false);
    const { rows } = await base.appli.query<{ has_measurements: boolean }>(
      `UPDATE article SET has_measurements = true WHERE id = $1 RETURNING has_measurements`,
      [a.id],
    );
    expect(rows[0]?.has_measurements).toBe(false);
  });
});

describe('F1.18 — la forme des mesures (D3)', () => {
  it.each([
    ['un tableau', [92]],
    ['un texte', { chest: '92' }],
    ['une clé inventée', { bras: 40 }],
    ['un décimal', { chest: 92.5 }],
    ['zéro', { chest: 0 }],
    ['au-delà de 300', { chest: 301 }],
    // Revue — le mode `lax` de jsonpath déroulait ces deux-là.
    ['une valeur en tableau', { chest: [92] }],
    ['un tableau vide', { chest: [] }],
  ])('%s : refusé', async (_quoi, mesures) => {
    const a = await unArticle();
    await expect(ecrire(a.id, mesures)).rejects.toMatchObject({ code: '23514' });
  });
});
