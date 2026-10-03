/**
 * verification-routes.test.ts — le câblage HTTP de la vérification boutique (F0.6)
 *
 * Le service est éprouvé dans `verification-service.test.ts`. Ici, on prouve
 * ce que seul Fastify peut casser : l'authentification exigée, la traduction
 * des erreurs Zod (MSISDN_INVALIDE vs REQUETE_INVALIDE), la forme des réponses
 * contre le contrat `@jp/contracts`, et le webhook — signature HMAC sur les
 * OCTETS BRUTS, empilement du seul identifiant de session, et un analyseur brut
 * ENCAPSULÉ qui ne fuit pas vers les autres routes JSON.
 */
import { createHmac, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { verification as contrat } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { enregistrerRoutes, type OptionsVerification } from '../src/modules/identite/routes.js';
import {
  PrestataireIndisponible,
  type Decision,
  type DemandeSession,
  type Prestataire,
  type SessionPrestataire,
} from '../src/modules/identite/prestataire/didit.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { creerUtilisateur, enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

const SECRET = 'secret-webhook-de-test-0123456789abcdef';
const HORLOGE_S = 1_790_000_000;
const WEBHOOK = '/prestataires/didit/webhook';

/** Un faux prestataire minimal : session stable par `vendorData` (D5). */
class FauxPrestataire implements Prestataire {
  indisponible = false;
  private readonly sessions = new Map<string, string>();

  async creerSession(d: DemandeSession): Promise<SessionPrestataire> {
    if (this.indisponible) throw new PrestataireIndisponible(503);
    const id = this.sessions.get(d.vendorData) ?? `sess-${randomUUID()}`;
    this.sessions.set(d.vendorData, id);
    return {
      sessionId: id,
      url: `https://verify.didit.test/session/${id}`,
      statut: 'Not Started',
      fluxId: 'wf-test',
      fluxVersion: 1,
    };
  }
  async lireDecision(sessionId: string): Promise<Decision> {
    return { session_id: sessionId, status: 'In Progress' };
  }
  async lienPiece(): Promise<string | null> {
    return null;
  }
}

let base: BaseDeTest;
let app: FastifyInstance;
let appSansConfig: FastifyInstance;
const empiles: Array<{ sessionId: string; eventId: string | null }> = [];

beforeAll(async () => {
  base = await demarrerBase();
  const options: OptionsVerification = {
    deps: {
      prestataire: new FauxPrestataire(),
      poivre: 'poivre-de-test-fixe-0123456789-abcdefghij',
    },
    webhook: { secret: SECRET, environnement: 'sandbox' },
    empiler: async (sessionId, eventId) => {
      empiles.push({ sessionId, eventId });
    },
    horlogeS: () => HORLOGE_S,
  };
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutes(f, db, options),
  });
  await app.ready();
  appSansConfig = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutes(f, db),
  });
  await appSansConfig.ready();
});

afterAll(async () => {
  await app?.close();
  await appSansConfig?.close();
  await base?.arreter();
});

/** Un propriétaire de boutique, avec une session ouverte ; rend l'en-tête. */
async function proprietaireConnecte(): Promise<{
  userId: string;
  entetes: Record<string, string>;
}> {
  const u = await creerUtilisateur(base.prisma, unEmailNeuf('verif-route'));
  await base.prisma.shop.create({
    data: { name: 'Boutique', slug: `boutique-${randomUUID()}`, userId: u.id },
  });
  const session = await ouvrirUneSession(base.prisma, u.id);
  return { userId: u.id, entetes: enTeteBearer(session.jetonAcces) };
}

const CORPS_VALIDE = { msisdn: '0341234567', nomTitulaire: 'RAKOTO Jean' };

function deposer(entetes: Record<string, string>, payload: unknown, cible = app) {
  return cible.inject({
    method: 'POST',
    url: contrat.PATHS.deposer,
    headers: { ...entetes, 'content-type': 'application/json' },
    payload: payload as Record<string, unknown>,
  });
}

/** Signe les octets EXACTS envoyés — HMAC-SHA256 hexadécimal (D7). */
function signer(brut: string, secret = SECRET): string {
  return createHmac('sha256', secret).update(brut).digest('hex');
}

function unWebhook(corps: Record<string, unknown>) {
  const brut = JSON.stringify(corps);
  return { brut, signature: signer(brut) };
}

function statusUpdated(sessionId: string, eventId: string) {
  return {
    event_id: eventId,
    webhook_type: 'status.updated',
    session_id: sessionId,
    environment: 'sandbox',
    status: 'Approved',
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// Les routes de la boutique
// ═══════════════════════════════════════════════════════════════════════════

describe('/boutique/verification', () => {
  it.each([
    ['POST', contrat.PATHS.deposer],
    ['GET', contrat.PATHS.statut],
    ['POST', contrat.PATHS.tentative],
  ] as const)('%s %s sans jeton : 401', async (method, url) => {
    const r = await app.inject({
      method,
      url,
      ...(method === 'POST' ? { payload: CORPS_VALIDE } : {}),
    });
    expect(r.statusCode).toBe(401);
    expect(r.json()).toMatchObject({ code: 'NON_AUTHENTIFIE' });
  });

  it('POST corps valide : 201 conforme à DepositResponseSchema', async () => {
    const { entetes } = await proprietaireConnecte();
    const r = await deposer(entetes, CORPS_VALIDE);
    expect(r.statusCode).toBe(201);
    const corps = contrat.DepositResponseSchema.parse(r.json());
    expect(corps.statut).toBe('en_cours');
    expect(corps.url).toMatch(/^https:\/\/verify\.didit\.test\/session\//);
  });

  it("POST msisdn '12345' : 400 MSISDN_INVALIDE", async () => {
    const { entetes } = await proprietaireConnecte();
    const r = await deposer(entetes, { ...CORPS_VALIDE, msisdn: '12345' });
    expect(r.statusCode).toBe(400);
    expect(r.json()).toMatchObject({ code: 'MSISDN_INVALIDE', champs: { msisdn: 'format' } });
  });

  it('POST nomTitulaire vide : 400 REQUETE_INVALIDE', async () => {
    const { entetes } = await proprietaireConnecte();
    const r = await deposer(entetes, { ...CORPS_VALIDE, nomTitulaire: '' });
    expect(r.statusCode).toBe(400);
    expect(r.json()).toMatchObject({ code: 'REQUETE_INVALIDE' });
  });

  it('GET : 200 conforme à StatusResponseSchema, url null (même après le dépôt)', async () => {
    const { entetes } = await proprietaireConnecte();

    const avant = await app.inject({ method: 'GET', url: contrat.PATHS.statut, headers: entetes });
    expect(avant.statusCode).toBe(200);
    expect(contrat.StatusResponseSchema.parse(avant.json())).toMatchObject({
      statut: 'absente',
      url: null,
    });

    const depot = await deposer(entetes, CORPS_VALIDE);
    const apres = await app.inject({ method: 'GET', url: contrat.PATHS.statut, headers: entetes });
    expect(apres.statusCode).toBe(200);
    const s = contrat.StatusResponseSchema.parse(apres.json());
    expect(s).toMatchObject({
      statut: 'en_cours',
      dossierId: depot.json<{ dossierId: string }>().dossierId,
      nomTitulaire: 'RAKOTO Jean',
      url: null,
    });
  });

  it('POST /tentative après un dépôt : 201, même dossier', async () => {
    const { entetes } = await proprietaireConnecte();
    const depot = await deposer(entetes, CORPS_VALIDE);
    const r = await app.inject({ method: 'POST', url: contrat.PATHS.tentative, headers: entetes });
    expect(r.statusCode).toBe(201);
    const corps = contrat.DepositResponseSchema.parse(r.json());
    expect(corps.dossierId).toBe(depot.json<{ dossierId: string }>().dossierId);
  });

  it('POST /tentative sans dossier : 404 INTROUVABLE', async () => {
    const { entetes } = await proprietaireConnecte();
    const r = await app.inject({ method: 'POST', url: contrat.PATHS.tentative, headers: entetes });
    expect(r.statusCode).toBe(404);
    expect(r.json()).toMatchObject({ code: 'INTROUVABLE' });
  });

  it("6e POST en moins d'une minute par le même utilisateur : 429 DEBIT_DEPASSE (5 par minute)", async () => {
    const { entetes } = await proprietaireConnecte();
    for (let i = 0; i < 5; i += 1) {
      const r = await deposer(entetes, CORPS_VALIDE);
      expect(r.statusCode).toBe(201);
    }
    const sixieme = await deposer(entetes, CORPS_VALIDE);
    expect(sixieme.statusCode).toBe(429);
    expect(sixieme.json()).toMatchObject({ code: 'DEBIT_DEPASSE' });

    // Le compteur est celui de l'UTILISATEUR : un autre compte n'est pas touché.
    const autre = await proprietaireConnecte();
    expect((await deposer(autre.entetes, CORPS_VALIDE)).statusCode).toBe(201);
  });

  it('dépôt et tentative partagent le même compteur : 3 dépôts + 2 reprises, la 6e requête → 429', async () => {
    const { entetes } = await proprietaireConnecte();
    for (let i = 0; i < 3; i += 1)
      expect((await deposer(entetes, CORPS_VALIDE)).statusCode).toBe(201);
    const tenter = () =>
      app.inject({ method: 'POST', url: contrat.PATHS.tentative, headers: entetes });
    expect((await tenter()).statusCode).toBe(201);
    expect((await tenter()).statusCode).toBe(201);
    const r = await tenter();
    expect(r.statusCode).toBe(429);
    expect(r.json()).toMatchObject({ code: 'DEBIT_DEPASSE' });
  });

  it("POST d'un compte sans boutique : 403 NON_AUTORISE", async () => {
    const u = await creerUtilisateur(base.prisma, unEmailNeuf('verif-route'));
    const session = await ouvrirUneSession(base.prisma, u.id);
    const r = await deposer(enTeteBearer(session.jetonAcces), CORPS_VALIDE);
    expect(r.statusCode).toBe(403);
    expect(r.json()).toMatchObject({ code: 'NON_AUTORISE' });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Le webhook
// ═══════════════════════════════════════════════════════════════════════════

describe('POST /prestataires/didit/webhook', () => {
  it("status.updated signé : 200 {recu:true}, empiler(session_id, event_id), SANS jeton d'auth", async () => {
    const sessionId = `sess-${randomUUID()}`;
    const eventId = `evt-${randomUUID()}`;
    const { brut, signature } = unWebhook(statusUpdated(sessionId, eventId));

    const r = await app.inject({
      method: 'POST',
      url: WEBHOOK,
      headers: {
        'content-type': 'application/json',
        'x-signature': signature,
        'x-timestamp': String(HORLOGE_S),
      },
      payload: brut,
    });

    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ recu: true });
    expect(empiles).toContainEqual({ sessionId, eventId });
  });

  it('signature fausse : 401 {recu:false}, empiler NON appelé', async () => {
    const sessionId = `sess-${randomUUID()}`;
    const brut = JSON.stringify(statusUpdated(sessionId, 'evt-1'));
    const r = await app.inject({
      method: 'POST',
      url: WEBHOOK,
      headers: {
        'content-type': 'application/json',
        'x-signature': signer(brut, 'un-autre-secret-0123456789abcdef'),
        'x-timestamp': String(HORLOGE_S),
      },
      payload: brut,
    });
    expect(r.statusCode).toBe(401);
    expect(r.json()).toEqual({ recu: false });
    expect(empiles.some((e) => e.sessionId === sessionId)).toBe(false);
  });

  it('octets modifiés après signature (espace ajouté) : 401 — la signature couvre les octets BRUTS', async () => {
    const sessionId = `sess-${randomUUID()}`;
    const brut = JSON.stringify(statusUpdated(sessionId, 'evt-2'));
    const r = await app.inject({
      method: 'POST',
      url: WEBHOOK,
      headers: {
        'content-type': 'application/json',
        'x-signature': signer(brut),
        'x-timestamp': String(HORLOGE_S),
      },
      payload: `${brut} `,
    });
    expect(r.statusCode).toBe(401);
    expect(empiles.some((e) => e.sessionId === sessionId)).toBe(false);
  });

  it('horodatage hors fenêtre (> 300 s) : 401, empiler NON appelé', async () => {
    const sessionId = `sess-${randomUUID()}`;
    const { brut, signature } = unWebhook(statusUpdated(sessionId, 'evt-3'));
    const r = await app.inject({
      method: 'POST',
      url: WEBHOOK,
      headers: {
        'content-type': 'application/json',
        'x-signature': signature,
        'x-timestamp': String(HORLOGE_S - 301),
      },
      payload: brut,
    });
    expect(r.statusCode).toBe(401);
    expect(empiles.some((e) => e.sessionId === sessionId)).toBe(false);
  });

  it("webhook_type 'user.updated' signé : 200 {recu:true}, sans empiler", async () => {
    const sessionId = `sess-${randomUUID()}`;
    const { brut, signature } = unWebhook({
      ...statusUpdated(sessionId, 'evt-4'),
      webhook_type: 'user.updated',
    });
    const r = await app.inject({
      method: 'POST',
      url: WEBHOOK,
      headers: {
        'content-type': 'application/json',
        'x-signature': signature,
        'x-timestamp': String(HORLOGE_S),
      },
      payload: brut,
    });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ recu: true });
    expect(empiles.some((e) => e.sessionId === sessionId)).toBe(false);
  });

  it.each([
    ['text/plain', { 'content-type': 'text/plain' }],
    ['absent', {}],
    ['application/json; charset=utf-8', { 'content-type': 'application/json; charset=utf-8' }],
  ] as const)("content-type %s : l'analyseur brut est posé, 200 et empilé", async (_nom, ct) => {
    const sessionId = `sess-${randomUUID()}`;
    const eventId = `evt-${randomUUID()}`;
    const { brut, signature } = unWebhook(statusUpdated(sessionId, eventId));
    const r = await app.inject({
      method: 'POST',
      url: WEBHOOK,
      headers: { ...ct, 'x-signature': signature, 'x-timestamp': String(HORLOGE_S) },
      payload: Buffer.from(brut, 'utf8'),
    });
    expect(r.statusCode).toBe(200);
    expect(empiles).toContainEqual({ sessionId, eventId });
  });

  it("l'analyseur brut est ENCAPSULÉ : /identite/connexion reçoit toujours un objet JSON analysé", async () => {
    const r = await app.inject({
      method: 'POST',
      url: '/identite/connexion',
      headers: { 'content-type': 'application/json' },
      payload: { email: unEmailNeuf('inconnu'), password: 'Mot-De-Passe-Solide-2026!' },
    });
    // Un Buffer à la place de l'objet ferait échouer Zod : 400 REQUETE_INVALIDE.
    expect(r.statusCode).toBe(401);
    expect(r.json()).toMatchObject({ code: 'IDENTIFIANTS_INCORRECTS' });
  });

  it('une route JSON authentifiée reçoit elle aussi un objet (dépôt 201 après le webhook)', async () => {
    const { entetes } = await proprietaireConnecte();
    const r = await deposer(entetes, CORPS_VALIDE);
    expect(r.statusCode).toBe(201);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// Sans configuration : un poste de dev démarre quand même
// ═══════════════════════════════════════════════════════════════════════════

describe('sans options de vérification', () => {
  it("POST /boutique/verification d'un propriétaire : 503 PRESTATAIRE_INDISPONIBLE", async () => {
    const { userId, entetes } = await proprietaireConnecte();
    const r = await deposer(entetes, CORPS_VALIDE, appSansConfig);
    expect(r.statusCode).toBe(503);
    expect(r.json()).toMatchObject({ code: 'PRESTATAIRE_INDISPONIBLE' });
    // Rien n'est écrit (fonctionnel §5.11).
    expect(await base.prisma.verificationRequest.count({ where: { demandeurId: userId } })).toBe(0);
  });

  it('webhook, même bien signé : 401 {recu:false}', async () => {
    const { brut, signature } = unWebhook(statusUpdated(`sess-${randomUUID()}`, 'evt-5'));
    const r = await appSansConfig.inject({
      method: 'POST',
      url: WEBHOOK,
      headers: {
        'content-type': 'application/json',
        'x-signature': signature,
        'x-timestamp': String(Math.floor(Date.now() / 1000)),
      },
      payload: brut,
    });
    expect(r.statusCode).toBe(401);
    expect(r.json()).toEqual({ recu: false });
  });
});
