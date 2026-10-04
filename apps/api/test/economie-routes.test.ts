/** economie-routes.test.ts — `PUT /moi/economie-donnees` et `Vary` (F0.9) */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { settings } from '@jp/contracts';
import { creerServeur, fusionnerVary } from '../src/plateforme/serveur.js';
import { enregistrerRoutes } from '../src/modules/identite/routes.js';
import { economieCompte } from '../src/modules/identite/economie.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { creerUtilisateur, enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    origines: ['https://jp.mg'],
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
  const utilisateur = await creerUtilisateur(base.prisma, unEmailNeuf('eco'));
  const session = await ouvrirUneSession(base.prisma, utilisateur.id);
  return { utilisateur, entetes: enTeteBearer(session.jetonAcces) };
}

const poser = (entetes: Record<string, string> | undefined, payload: unknown) =>
  app.inject({
    method: 'PUT',
    url: settings.PATHS.economie,
    ...(entetes ? { headers: entetes } : {}),
    payload: payload as Record<string, unknown>,
  });

describe('F0.9 — PUT /moi/economie-donnees', () => {
  it('sans jeton : 401', async () => {
    expect((await poser(undefined, { actif: true })).statusCode).toBe(401);
  });

  it('pose la copie du compte, dans les deux sens', async () => {
    const { utilisateur, entetes } = await unCompteConnecte();
    expect((await poser(entetes, { actif: true })).json()).toEqual({ actif: true });
    expect(await economieCompte.lire(base.prisma, utilisateur.id)).toBe(true);
    await poser(entetes, { actif: false });
    expect(await economieCompte.lire(base.prisma, utilisateur.id)).toBe(false);
  });

  it.each([[{ actif: 'oui' }], [{}], [{ actif: true, x: 1 }]])('%j : 400', async (corps) => {
    const { entetes } = await unCompteConnecte();
    expect((await poser(entetes, corps)).statusCode).toBe(400);
  });

  it('un compte anonymisé n’est pas réécrit', async () => {
    const { utilisateur, entetes } = await unCompteConnecte();
    await base.proprietaire.query(
      `UPDATE app_user SET status = 'deleted', email = 'supprime+' || id || '@jp.invalid',
         first_name = NULL, last_name = NULL, phone = NULL, photo_url = NULL, birth_date = NULL,
         gender = NULL, password_fingerprint = NULL, deleted_at = now()
       WHERE id = $1`,
      [utilisateur.id],
    );
    expect((await poser(entetes, { actif: true })).statusCode).toBe(401);
  });
});

describe('F0.9 — RE-7 : les réponses déclarent ce dont elles dépendent', () => {
  it('Vary porte la langue et l’économie de données, succès comme erreur', async () => {
    const { entetes } = await unCompteConnecte();
    for (const r of [await poser(entetes, { actif: true }), await poser(undefined, {})]) {
      const vary = String(r.headers['vary']);
      expect(vary).toContain('Accept-Language');
      expect(vary).toContain('X-Data-Saver');
    }
  });
});

describe('F0.9 — Vary se FUSIONNE, il n’écrase pas celui de CORS (revue)', () => {
  it('une réponse à une origine autorisée garde Origin ET ajoute les deux en-têtes', async () => {
    const { entetes } = await unCompteConnecte();
    const r = await app.inject({
      method: 'PUT',
      url: settings.PATHS.economie,
      headers: { ...entetes, origin: 'https://jp.mg' },
      payload: { actif: true },
    });
    const vary = String(r.headers['vary']).toLowerCase();
    for (const n of ['origin', 'accept-language', 'x-data-saver']) expect(vary).toContain(n);
  });

  it('une route inconnue aussi', async () => {
    const r = await app.inject({ method: 'GET', url: '/nulle-part' });
    expect(String(r.headers['vary'])).toContain('X-Data-Saver');
  });

  it('fusionnerVary : sans doublon, casse ignorée, tableaux acceptés', () => {
    expect(fusionnerVary('Origin', ['Accept-Language'])).toBe('Origin, Accept-Language');
    expect(fusionnerVary('origin, accept-language', ['Accept-Language'])).toBe(
      'origin, accept-language',
    );
    expect(fusionnerVary(undefined, ['A', 'B'])).toBe('A, B');
    expect(fusionnerVary(['Origin', 'Accept-Encoding'], ['A'])).toBe('Origin, Accept-Encoding, A');
  });
});
