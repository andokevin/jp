/**
 * compte-routes.test.ts — le câblage HTTP du compte (F0.11, spec §6)
 *
 * Les règles métier sont éprouvées dans `compte.test.ts`. Ici, seulement ce
 * que la route ajoute : l'authentification, les codes HTTP, la fenêtre de
 * confiance (R-C17) et son ORDRE par rapport au mot de confirmation, le corps
 * 409 avec ses blocages, le débit de la demande de suppression.
 *
 * Même montage qu'`identite-routes.test.ts` : l'application Fastify réelle,
 * PostgreSQL réel sous `jp_app`.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { account } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { enregistrerRoutes } from '../src/modules/identite/routes.js';
import { marquerReverifiee } from '../src/plateforme/auth.js';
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
  const utilisateur = await creerUtilisateur(base.prisma, unEmailNeuf('cpt-route'));
  const session = await ouvrirUneSession(base.prisma, utilisateur.id);
  return { utilisateur, session, entetes: enTeteBearer(session.jetonAcces) };
}

async function statutEnBase(userId: string) {
  const { rows } = await base.proprietaire.query(
    `SELECT status::text AS status, deletion_requested_at FROM app_user WHERE id = $1`,
    [userId],
  );
  return rows[0]!;
}

const demanderSuppression = (entetes: Record<string, string>, confirmation: unknown) =>
  app.inject({
    method: 'POST',
    url: account.PATHS.suppression,
    headers: entetes,
    payload: { confirmation },
  });

describe('F0.11 routes — authentification', () => {
  it.each([
    ['GET', account.PATHS.compte],
    ['POST', account.PATHS.desactivation],
    ['POST', account.PATHS.reactivation],
    ['POST', account.PATHS.suppression],
    ['DELETE', account.PATHS.suppression],
  ] as const)('%s %s sans jeton : 401', async (method, url) => {
    const reponse = await app.inject({
      method,
      url,
      ...(method === 'POST' ? { payload: { confirmation: 'SUPPRIMER' } } : {}),
    });
    expect(reponse.statusCode).toBe(401);
  });
});

describe('GET /moi/compte', () => {
  it('200, conforme à AccountStatusResponseSchema', async () => {
    const { entetes } = await unCompteConnecte();
    const reponse = await app.inject({
      method: 'GET',
      url: account.PATHS.compte,
      headers: entetes,
    });
    expect(reponse.statusCode).toBe(200);
    const corps = account.AccountStatusResponseSchema.parse(reponse.json());
    expect(corps).toMatchObject({ statut: 'active', suppressionPrevueLe: null, blocages: [] });
  });
});

describe('POST /moi/desactivation et /moi/reactivation', () => {
  it('désactiver puis réactiver : 200 + état, à chaque fois', async () => {
    const { utilisateur, entetes } = await unCompteConnecte();
    const off = await app.inject({
      method: 'POST',
      url: account.PATHS.desactivation,
      headers: entetes,
    });
    expect(off.statusCode).toBe(200);
    expect(account.AccountStatusResponseSchema.parse(off.json()).statut).toBe('deactivated');
    // Désactivée, elle se connecte encore : c'est ainsi qu'on réactive.
    const on = await app.inject({
      method: 'POST',
      url: account.PATHS.reactivation,
      headers: entetes,
    });
    expect(on.statusCode).toBe(200);
    expect(account.AccountStatusResponseSchema.parse(on.json()).statut).toBe('active');
    expect((await statutEnBase(utilisateur.id)).status).toBe('active');
  });

  it('compte suspendu : réactivation 403 COMPTE_SUSPENDU', async () => {
    const { utilisateur, entetes } = await unCompteConnecte();
    await base.proprietaire.query(`UPDATE app_user SET status = 'suspended' WHERE id = $1`, [
      utilisateur.id,
    ]);
    const reponse = await app.inject({
      method: 'POST',
      url: account.PATHS.reactivation,
      headers: entetes,
    });
    expect(reponse.statusCode).toBe(403);
    expect(reponse.json().code).toBe('COMPTE_SUSPENDU');
  });
});

describe('POST /moi/suppression', () => {
  it('mot juste, sans fenêtre de confiance : 403 REVERIFICATION_REQUISE, rien de programmé', async () => {
    const { utilisateur, entetes } = await unCompteConnecte();
    const reponse = await demanderSuppression(entetes, 'SUPPRIMER');
    expect(reponse.statusCode).toBe(403);
    expect(reponse.json().code).toBe('REVERIFICATION_REQUISE');
    expect(await statutEnBase(utilisateur.id)).toEqual({
      status: 'active',
      deletion_requested_at: null,
    });
  });

  it('mot faux SANS fenêtre : 400 CONFIRMATION_INVALIDE, pas 403 — le mot est vérifié d’abord', async () => {
    const { entetes } = await unCompteConnecte();
    const reponse = await demanderSuppression(entetes, 'SUPPRIME');
    expect(reponse.statusCode).toBe(400);
    expect(reponse.json()).toMatchObject({
      code: 'CONFIRMATION_INVALIDE',
      champs: { confirmation: 'mot' },
    });
  });

  it('corps invalide (confirmation absente ou trop longue) : 400 CONFIRMATION_INVALIDE', async () => {
    const { entetes } = await unCompteConnecte();
    const absente = await app.inject({
      method: 'POST',
      url: account.PATHS.suppression,
      headers: entetes,
      payload: {},
    });
    expect(absente.statusCode).toBe(400);
    expect(absente.json().code).toBe('CONFIRMATION_INVALIDE');
    const longue = await demanderSuppression(entetes, 'S'.repeat(41));
    expect(longue.statusCode).toBe(400);
    expect(longue.json().code).toBe('CONFIRMATION_INVALIDE');
  });

  it('fenêtre ouverte et mot juste : 202 + échéance à 30 jours', async () => {
    const { utilisateur, session, entetes } = await unCompteConnecte();
    await marquerReverifiee(base.prisma, session.sessionId);
    const avant = Date.now();
    const reponse = await demanderSuppression(entetes, 'fafao');
    expect(reponse.statusCode).toBe(202);
    const corps = account.AccountStatusResponseSchema.parse(reponse.json());
    expect(corps.statut).toBe('deactivated');
    const prevue = new Date(corps.suppressionPrevueLe!).getTime();
    const trenteJours = account.DELETION_DELAY_DAYS * 24 * 3_600_000;
    expect(prevue).toBeGreaterThanOrEqual(avant + trenteJours - 1_000);
    expect(prevue).toBeLessThanOrEqual(Date.now() + trenteJours + 1_000);
    expect((await statutEnBase(utilisateur.id)).deletion_requested_at).not.toBeNull();
  });

  it('une commande en cours : 409 SUPPRESSION_BLOQUEE, blocages dans le corps', async () => {
    const { utilisateur, session, entetes } = await unCompteConnecte();
    await marquerReverifiee(base.prisma, session.sessionId);
    const { rows } = await base.proprietaire.query<{ id: string }>(
      `INSERT INTO sales_order (id, numero, buyer_id, status, universe_key, subtotal, total, updated_at)
       VALUES (gen_random_uuid(), $1, $2, 'paid', 'mode', 10000, 10000, now()) RETURNING id`,
      [`C-${randomUUID()}`, utilisateur.id],
    );
    const reponse = await demanderSuppression(entetes, 'SUPPRIMER');
    expect(reponse.statusCode).toBe(409);
    const corps = reponse.json();
    expect(corps.code).toBe('SUPPRESSION_BLOQUEE');
    expect(corps.message).toEqual(expect.any(String));
    expect(account.DeletionBlockedSchema.parse(corps).blocages).toEqual([
      { code: 'COMMANDE_EN_COURS_ACHAT', nombre: 1, commandeId: rows[0]!.id },
    ]);
    expect((await statutEnBase(utilisateur.id)).deletion_requested_at).toBeNull();
  });

  it('débit : la 6e demande en 10 minutes est refusée (429), même si les précédentes ont échoué', async () => {
    const { entetes } = await unCompteConnecte();
    for (let i = 0; i < 5; i += 1) {
      expect((await demanderSuppression(entetes, 'faux')).statusCode).toBe(400);
    }
    const sixieme = await demanderSuppression(entetes, 'SUPPRIMER');
    expect(sixieme.statusCode).toBe(429);
    expect(sixieme.json().code).toBe('DEBIT_DEPASSE');
  });

  it('le débit est par compte : une autre personne n’est pas freinée', async () => {
    const a = await unCompteConnecte();
    for (let i = 0; i < 6; i += 1) await demanderSuppression(a.entetes, 'faux');
    const b = await unCompteConnecte();
    expect((await demanderSuppression(b.entetes, 'faux')).statusCode).toBe(400);
  });
});

describe('DELETE /moi/suppression', () => {
  it('annuler : 200 + état actif, puis de nouveau : 404 SUPPRESSION_ABSENTE', async () => {
    const { utilisateur, session, entetes } = await unCompteConnecte();
    await marquerReverifiee(base.prisma, session.sessionId);
    expect((await demanderSuppression(entetes, 'SUPPRIMER')).statusCode).toBe(202);

    const annulee = await app.inject({
      method: 'DELETE',
      url: account.PATHS.suppression,
      headers: entetes,
    });
    expect(annulee.statusCode).toBe(200);
    expect(account.AccountStatusResponseSchema.parse(annulee.json())).toMatchObject({
      statut: 'active',
      suppressionPrevueLe: null,
    });
    expect(await statutEnBase(utilisateur.id)).toEqual({
      status: 'active',
      deletion_requested_at: null,
    });

    const encore = await app.inject({
      method: 'DELETE',
      url: account.PATHS.suppression,
      headers: entetes,
    });
    expect(encore.statusCode).toBe(404);
    expect(encore.json().code).toBe('SUPPRESSION_ABSENTE');
  });
});
