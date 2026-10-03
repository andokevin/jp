/**
 * F0.7 — le résumé de boutique sur une base réelle
 *
 * La projection est pure ; ce qui mérite une vraie base, c'est le `select` :
 * que les colonnes demandées existent, qu'elles portent les noms que Prisma
 * attend *(la dérive `statut`/`state` de F0.6 l'a montré)*, et qu'une liste
 * entière se résume en une seule requête.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { shop as contrat } from '@jp/contracts';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { SELECT_RESUME_BOUTIQUE, resumeBoutique } from '../src/modules/identite/index.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

let compteur = 0;
function unique(prefixe: string): string {
  compteur += 1;
  return `${prefixe}-${Date.now()}-${compteur}`;
}

async function boutique(statut: contrat.ShopVerificationStatus): Promise<string> {
  const { rows: u } = await base.appli.query<{ id: string }>(
    `INSERT INTO app_user (id, email) VALUES (gen_random_uuid(), $1) RETURNING id`,
    [`${unique('u')}@jp.mg`],
  );
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO shop (id, user_id, name, slug, verification_status)
     VALUES (gen_random_uuid(), $1, 'Rasoa Mode', $2, $3) RETURNING id`,
    [u[0]!.id, unique('rasoa'), statut],
  );
  return rows[0]!.id;
}

describe('F0.7 — le résumé de boutique', () => {
  it('le badge ne vaut vrai que pour la boutique vérifiée, lu en base', async () => {
    const ids = Object.fromEntries(
      await Promise.all(
        contrat.SHOP_VERIFICATION_STATUSES.map(async (s) => [s, await boutique(s)] as const),
      ),
    );

    const lignes = await base.prisma.shop.findMany({
      where: { id: { in: Object.values(ids) } },
      select: SELECT_RESUME_BOUTIQUE,
    });
    const badges = Object.fromEntries(
      lignes.map((l) => {
        const statut = Object.entries(ids).find(([, id]) => id === l.id)![0];
        return [statut, resumeBoutique(l).verifiee];
      }),
    );

    expect(badges).toEqual({ unverified: false, pending: false, verified: true, rejected: false });
  });

  it('chaque résumé passe le schéma STRICT : le statut brut n’y est pas', async () => {
    const id = await boutique('rejected');
    const ligne = await base.prisma.shop.findUniqueOrThrow({
      where: { id },
      select: SELECT_RESUME_BOUTIQUE,
    });
    const resume = resumeBoutique(ligne);

    expect(contrat.ShopSummarySchema.safeParse(resume).success).toBe(true);
    expect(JSON.stringify(resume)).not.toMatch(/verification|rejected/i);
  });

  it('une liste se résume en UNE requête, badge compris (D3)', async () => {
    const ids = await Promise.all(Array.from({ length: 50 }, () => boutique('verified')));
    const lignes = await base.prisma.shop.findMany({
      where: { id: { in: ids } },
      select: SELECT_RESUME_BOUTIQUE,
    });
    const resumes = lignes.map(resumeBoutique);

    // Le badge est déjà là : aucune requête de plus par vignette.
    expect(resumes).toHaveLength(50);
    expect(resumes.every((r) => r.verifiee)).toBe(true);
  });
});
