/**
 * F0.5 — ce que la base garantit seule sur le profil acheteur
 *
 * Même règle que `compte-schema.test.ts` : chaque test répond à « qu'est-ce
 * qui casse si on retire cette ligne de la migration ? ». Tout passe par
 * `jp_app`, le rôle de l'application : c'est lui que les contraintes doivent
 * arrêter.
 *
 * Le dernier bloc compare les listes de la base à celles du contrat : elles
 * existent en deux copies, et seul un test les empêche de diverger.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { profile } from '@jp/contracts';
import { demarrerBase, type BaseDeTest } from './conteneur.js';

let base: BaseDeTest;

beforeAll(async () => {
  base = await demarrerBase();
});

afterAll(async () => {
  await base?.arreter();
});

const CHECK = '23514';
const VALEUR_ENUM_INCONNUE = '22P02';

async function acheteuse(): Promise<string> {
  const { rows } = await base.appli.query<{ id: string }>(
    `INSERT INTO app_user (id, email) VALUES (gen_random_uuid(), $1) RETURNING id`,
    [`p-${crypto.randomUUID()}@jp.mg`],
  );
  await base.appli.query(`INSERT INTO buyer_profile (user_id) VALUES ($1)`, [rows[0]!.id]);
  return rows[0]!.id;
}

/** Pose une colonne et rend la promesse : le test dit s'il attend un refus. */
async function poser(colonnes: string, valeurs: unknown[]): Promise<unknown> {
  const id = await acheteuse();
  return base.appli.query(`UPDATE buyer_profile SET ${colonnes} WHERE user_id = $1`, [
    id,
    ...valeurs,
  ]);
}

describe('F0.5 — un profil vide est un profil valide', () => {
  it('la ligne par défaut passe toutes les contraintes, listes vides comprises', async () => {
    const id = await acheteuse();
    const { rows } = await base.appli.query<{ styles: string[]; colors: string[] }>(
      `SELECT styles, colors FROM buyer_profile WHERE user_id = $1`,
      [id],
    );
    expect(rows[0]).toEqual({ styles: [], colors: [] });
  });

  it('un profil complet et juste passe', async () => {
    await poser(
      `top_size = 'M', bottom_size = '3XL', shoe_size = 38, morphology = 'round',
       budget_min = 20000, budget_max = 50000,
       styles = ARRAY['wax', 'traditionnel'], colors = ARRAY['rouge', 'noir'],
       chest_cm = 92, waist_cm = 74, hip_cm = 100`,
      [],
    );
  });
});

describe('F0.5 — les tailles : une bande lettre, jamais la saisie', () => {
  it.each([['38'], ['m'], ['XXXL'], ['']])('taille du haut « %s » : refusée', async (v) => {
    await expect(poser(`top_size = $2`, [v])).rejects.toMatchObject({
      code: CHECK,
      constraint: 'buyer_profile_taille_haut_connue',
    });
  });

  it('taille du bas inconnue : refusée par sa propre contrainte', async () => {
    await expect(poser(`bottom_size = 'XXS'`, [])).rejects.toMatchObject({
      constraint: 'buyer_profile_taille_bas_connue',
    });
  });

  it('pointure : 34 et 48 passent, 33 et 49 non', async () => {
    await poser(`shoe_size = 34`, []);
    await poser(`shoe_size = 48`, []);
    for (const p of [33, 49]) {
      await expect(poser(`shoe_size = $2`, [p])).rejects.toMatchObject({
        constraint: 'buyer_profile_pointure_bornee',
      });
    }
  });
});

describe('F0.5 — la morphologie', () => {
  it('une valeur hors de l’énuméré est refusée avant même la contrainte', async () => {
    await expect(poser(`morphology = 'sablier'`, [])).rejects.toMatchObject({
      code: VALEUR_ENUM_INCONNUE,
    });
  });
});

describe('F0.5 — le budget : une fourchette entière, à deux bornes', () => {
  it('une borne seule est refusée, dans un sens comme dans l’autre', async () => {
    for (const c of [`budget_min = 1000`, `budget_max = 1000`]) {
      await expect(poser(c, [])).rejects.toMatchObject({
        constraint: 'buyer_profile_budget_complet',
      });
    }
  });

  it('inversée, négative ou au-delà de dix millions : refusée', async () => {
    for (const [min, max] of [
      [50000, 20000],
      [-1, 1000],
      [0, 10_000_001],
    ]) {
      await expect(poser(`budget_min = $2, budget_max = $3`, [min, max])).rejects.toMatchObject({
        constraint: 'buyer_profile_budget_borne',
      });
    }
  });

  it('les bords passent : 0 à 0, 0 à dix millions', async () => {
    await poser(`budget_min = 0, budget_max = 0`, []);
    await poser(`budget_min = 0, budget_max = 10000000`, []);
  });
});

describe('F0.5 — styles et couleurs : sous-ensembles bornés, sans doublon', () => {
  it('un style inconnu est refusé', async () => {
    await expect(poser(`styles = ARRAY['boheme']`, [])).rejects.toMatchObject({
      constraint: 'buyer_profile_styles_connus',
    });
  });

  it('un doublon est refusé, même dans une liste courte', async () => {
    await expect(poser(`styles = ARRAY['wax', 'wax']`, [])).rejects.toMatchObject({
      constraint: 'buyer_profile_styles_sans_doublon',
    });
    await expect(poser(`colors = ARRAY['noir', 'noir']`, [])).rejects.toMatchObject({
      constraint: 'buyer_profile_couleurs_sans_doublon',
    });
  });

  it('un élément NULL est refusé', async () => {
    await expect(poser(`colors = ARRAY['noir', NULL]`, [])).rejects.toMatchObject({
      code: CHECK,
    });
  });

  it('cinq couleurs passent, six non', async () => {
    await poser(`colors = ARRAY['noir', 'blanc', 'gris', 'beige', 'marron']`, []);
    await expect(
      poser(`colors = ARRAY['noir', 'blanc', 'gris', 'beige', 'marron', 'rouge']`, []),
    ).rejects.toMatchObject({ constraint: 'buyer_profile_couleurs_max_5' });
  });

  it('les six styles passent ensemble', async () => {
    await poser(`styles = $2::text[]`, [[...profile.STYLES]]);
  });

  it('« aucun » s’écrit {} : NULL est refusé', async () => {
    await expect(poser(`styles = NULL`, [])).rejects.toMatchObject({ code: '23502' });
  });
});

describe('F0.5 — les mesures, en centimètres entiers', () => {
  it.each([
    ['chest_cm', 'buyer_profile_poitrine_bornee'],
    ['waist_cm', 'buyer_profile_taille_cm_bornee'],
    ['hip_cm', 'buyer_profile_hanches_bornees'],
  ])('%s : 40 et 200 passent, 39 et 201 non', async (colonne, contrainte) => {
    await poser(`${colonne} = 40`, []);
    await poser(`${colonne} = 200`, []);
    for (const v of [39, 201]) {
      await expect(poser(`${colonne} = $2`, [v])).rejects.toMatchObject({
        constraint: contrainte,
      });
    }
  });
});

describe('F0.5 — la base et le contrat disent la même chose', () => {
  async function definition(nom: string): Promise<string> {
    const { rows } = await base.appli.query<{ def: string }>(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = $1`,
      [nom],
    );
    expect(rows, nom).toHaveLength(1);
    return rows[0]!.def;
  }

  /** Les littéraux 'xxx' d'une définition, dans l'ordre. */
  const litteraux = (def: string) => [...def.matchAll(/'([^']+)'/g)].map((m) => m[1]);

  it('tailles', async () => {
    expect(litteraux(await definition('buyer_profile_taille_haut_connue'))).toEqual([
      ...profile.SIZE_BANDS,
    ]);
    expect(litteraux(await definition('buyer_profile_taille_bas_connue'))).toEqual([
      ...profile.SIZE_BANDS,
    ]);
  });

  it('styles et couleurs', async () => {
    expect(litteraux(await definition('buyer_profile_styles_connus'))).toEqual([...profile.STYLES]);
    expect(litteraux(await definition('buyer_profile_couleurs_connues'))).toEqual([
      ...profile.COLORS,
    ]);
  });

  it('bornes : pointure, budget, mesures, cardinalités', async () => {
    const pointure = await definition('buyer_profile_pointure_bornee');
    expect(pointure).toContain(`>= ${profile.SHOE_SIZE_MIN}`);
    expect(pointure).toContain(`<= ${profile.SHOE_SIZE_MAX}`);
    expect(await definition('buyer_profile_budget_borne')).toContain(`${profile.BUDGET_MAX}`);
    const poitrine = await definition('buyer_profile_poitrine_bornee');
    expect(poitrine).toContain(`>= ${profile.MEASURE_MIN_CM}`);
    expect(poitrine).toContain(`<= ${profile.MEASURE_MAX_CM}`);
    expect(await definition('buyer_profile_styles_max_6')).toContain(`<= ${profile.STYLES_MAX}`);
    expect(await definition('buyer_profile_couleurs_max_5')).toContain(`<= ${profile.COLORS_MAX}`);
  });

  it('morphologie : l’énuméré', async () => {
    const { rows } = await base.appli.query<{ v: string }>(
      `SELECT unnest(enum_range(NULL::morphology))::text AS v`,
    );
    expect(rows.map((r) => r.v)).toEqual([...profile.MORPHOLOGIES]);
  });
});
