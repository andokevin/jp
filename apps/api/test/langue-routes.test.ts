/**
 * langue-routes.test.ts — `PUT /moi/langue` (F0.8, spec §4)
 *
 * L'application Fastify réelle, PostgreSQL réel sous `jp_app`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { settings } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { enregistrerRoutes } from '../src/modules/identite/routes.js';
import { langueCompte } from '../src/modules/identite/langue.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { creerUtilisateur, enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (fastify, db) => {
      enregistrerRoutes(fastify, db);
    },
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

async function unCompteConnecte() {
  const utilisateur = await creerUtilisateur(base.prisma, unEmailNeuf('langue'));
  const session = await ouvrirUneSession(base.prisma, utilisateur.id);
  return { utilisateur, entetes: enTeteBearer(session.jetonAcces) };
}

const poser = (entetes: Record<string, string> | undefined, payload: unknown) =>
  app.inject({
    method: 'PUT',
    url: settings.PATHS.langue,
    ...(entetes ? { headers: entetes } : {}),
    payload: payload as Record<string, unknown>,
  });

describe('F0.8 — PUT /moi/langue', () => {
  it('sans jeton : 401', async () => {
    expect((await poser(undefined, { langue: 'mg' })).statusCode).toBe(401);
  });

  it('pose la langue du compte, et la façade la relit', async () => {
    const { utilisateur, entetes } = await unCompteConnecte();
    const r = await poser(entetes, { langue: 'fr' });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ langue: 'fr' });
    expect(await langueCompte.lire(base.prisma, utilisateur.id)).toBe('fr');
    await poser(entetes, { langue: 'mg' });
    expect(await langueCompte.lire(base.prisma, utilisateur.id)).toBe('mg');
  });

  it('rejouer la même requête rend la même réponse', async () => {
    const { entetes } = await unCompteConnecte();
    const a = await poser(entetes, { langue: 'fr' });
    const b = await poser(entetes, { langue: 'fr' });
    expect(b.statusCode).toBe(200);
    expect(b.json()).toEqual(a.json());
  });

  it.each([[{ langue: 'en' }], [{ langue: 'MG' }], [{}], [{ langue: 'mg', autre: 1 }]])(
    '%j : 400 — l’anglais n’est pas une langue d’écran (RL-1)',
    async (corps) => {
      const { entetes } = await unCompteConnecte();
      const r = await poser(entetes, corps);
      expect(r.statusCode).toBe(400);
      expect(r.json()).toMatchObject({ code: 'REQUETE_INVALIDE' });
    },
  );

  it('un compte anonymisé dont la session vivait encore n’est pas réécrit', async () => {
    const { utilisateur, entetes } = await unCompteConnecte();
    await base.proprietaire.query(
      `UPDATE app_user SET status = 'deleted', email = 'supprime+' || id || '@jp.invalid',
         first_name = NULL, last_name = NULL, phone = NULL, photo_url = NULL, birth_date = NULL,
         gender = NULL, password_fingerprint = NULL, deleted_at = now(), language = 'fr'
       WHERE id = $1`,
      [utilisateur.id],
    );
    expect((await poser(entetes, { langue: 'mg' })).statusCode).toBe(401);
    const { rows } = await base.proprietaire.query(
      `SELECT language::text AS l FROM app_user WHERE id = $1`,
      [utilisateur.id],
    );
    expect(rows[0]!.l).toBe('fr');
  });

  it('l’erreur arrive dans la langue annoncée par l’en-tête', async () => {
    const { entetes } = await unCompteConnecte();
    const r = await app.inject({
      method: 'PUT',
      url: settings.PATHS.langue,
      headers: { ...entetes, 'accept-language': 'mg' },
      payload: { langue: 'en' },
    });
    const fr = await app.inject({
      method: 'PUT',
      url: settings.PATHS.langue,
      headers: { ...entetes, 'accept-language': 'fr' },
      payload: { langue: 'en' },
    });
    expect(r.json().message).not.toBe(fr.json().message);
  });
});
