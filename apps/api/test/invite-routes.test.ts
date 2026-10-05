/**
 * F0.10 — la liste blanche, POST /invites, le rattachement à l'ouverture de session.
 *
 * Spec : docs/specs/F0.10-invite.md §3 (D3, D4, D5) et RI-4 à RI-6.
 */
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { guest } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { INVITE } from '../src/plateforme/acces.js';
import { creerSessionInvitee, rattacherInvite } from '../src/plateforme/invite.js';
import { enregistrerRoutes, PLAFOND_INVITE_IP } from '../src/modules/identite/routes.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import {
  creerUtilisateur,
  enTeteBearer,
  ouvrirUneSession,
  poserOtp,
  unEmailNeuf,
} from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;
/** Ce que la route d'essai `'invite'` a vu — pour prouver que la garde a posé `req.invite`. */
let vu: { invite: unknown; identite: unknown } | null = null;
let appelsFermee = 0;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (fastify, db) => {
      enregistrerRoutes(fastify, db);
      // Deux routes d'essai : l'une sans déclaration (donc « compte »),
      // l'autre « invite » — la forme que prendra POST /reservations (F1.10).
      fastify.get('/essai/fermee', async () => {
        appelsFermee += 1;
        return { ok: true };
      });
      fastify.post('/essai/invite', INVITE, async (req) => {
        vu = { invite: req.invite, identite: req.identite };
        return { ok: true };
      });
    },
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

let ip = 0;
/** Une adresse neuve par appel : le débit de POST /invites est par adresse (D7). */
const nouvelleAdresse = () => `10.10.${Math.floor(++ip / 250)}.${ip % 250}`;

async function uneSessionInvitee(): Promise<string> {
  const r = await app.inject({
    method: 'POST',
    url: guest.PATHS.invites,
    remoteAddress: nouvelleAdresse(),
  });
  expect(r.statusCode).toBe(201);
  return guest.GuestSessionResponseSchema.parse(r.json()).guestToken;
}

async function idSession(jeton: string): Promise<string> {
  const hash = createHash('sha256').update(jeton).digest('hex');
  const s = await base.prisma.guestSession.findUniqueOrThrow({ where: { tokenHash: hash } });
  return s.id;
}

let n = 0;
async function uneVariante(): Promise<string> {
  n += 1;
  const vendeuse = await creerUtilisateur(base.prisma, unEmailNeuf('vendeuse'));
  const shop = await base.prisma.shop.create({
    data: { userId: vendeuse.id, name: 'B', slug: `b-${Date.now()}-${n}` },
  });
  const article = await base.prisma.article.create({
    data: { shopId: shop.id, universeKey: 'mode', name: 'Robe', priceAriary: 50000 },
  });
  const variante = await base.prisma.variant.create({
    data: { articleId: article.id, stockQuantity: 3 },
  });
  return variante.id;
}

type Statut = 'active' | 'queued' | 'expired' | 'consumed' | 'cancelled';
async function reserverEnInvite(jeton: string, status: Statut = 'active'): Promise<string> {
  const r = await base.prisma.reservation.create({
    data: {
      variantId: await uneVariante(),
      guestSessionId: await idSession(jeton),
      status,
      expiresAt: new Date(Date.now() + 30 * 60_000),
    },
  });
  return r.id;
}

async function verifierAvec(email: string, corps: Record<string, unknown> = {}) {
  await poserOtp(base.prisma, email, '123456');
  return app.inject({
    method: 'POST',
    url: '/identite/otp/verifier',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    payload: { email, code: '123456', ...corps },
  });
}

describe('D3 — la liste blanche', () => {
  it('les routes ouvertes sont exactement celles-ci', () => {
    // Ajouter une route publique casse ce test : c'est voulu. Une ouverture
    // est une décision relue, pas un oubli d'`exigerIdentite`.
    expect(app.routesOuvertes()).toEqual([
      'GET /identite/recuperation/:numero (public)',
      'GET /sante (public)',
      'POST /essai/invite (invite)',
      'POST /identite/connexion (public)',
      'POST /identite/email/contester (public)',
      'POST /identite/otp/emettre (public)',
      'POST /identite/otp/verifier (public)',
      'POST /identite/rafraichir (public)',
      'POST /identite/recuperation (public)',
      'POST /identite/recuperation/:numero/code (public)',
      'POST /identite/recuperation/:numero/confirmer (public)',
      'POST /invites (public)',
      'POST /prestataires/didit/webhook (public)',
    ]);
  });

  it('une route sans déclaration refuse sans jeton — et son gestionnaire ne tourne pas', async () => {
    const avant = appelsFermee;
    const r = await app.inject({ method: 'GET', url: '/essai/fermee' });
    expect(r.statusCode).toBe(401);
    expect(r.json()).toMatchObject({ code: 'NON_AUTHENTIFIE' });
    expect(appelsFermee).toBe(avant);
  });

  it('la même route passe avec un jeton de compte', async () => {
    const u = await creerUtilisateur(base.prisma, unEmailNeuf('fermee'));
    const s = await ouvrirUneSession(base.prisma, u.id);
    const r = await app.inject({
      method: 'GET',
      url: '/essai/fermee',
      headers: enTeteBearer(s.jetonAcces),
    });
    expect(r.statusCode).toBe(200);
  });

  it('un jeton invité n’ouvre pas une route « compte »', async () => {
    const jeton = await uneSessionInvitee();
    const r = await app.inject({
      method: 'GET',
      url: '/essai/fermee',
      headers: { 'x-guest-session': jeton },
    });
    expect(r.statusCode).toBe(401);
  });

  it('HEAD suit le GET qu’il accompagne : fermé', async () => {
    const r = await app.inject({ method: 'HEAD', url: '/essai/fermee' });
    expect(r.statusCode).toBe(401);
  });

  it('la pré-requête CORS n’est pas fermée par la garde', async () => {
    const r = await app.inject({
      method: 'OPTIONS',
      url: '/essai/fermee',
      headers: { origin: 'https://ailleurs.example', 'access-control-request-method': 'GET' },
    });
    expect(r.statusCode).not.toBe(401);
  });

  it('une adresse sans route reste un 404, pas un 401', async () => {
    const r = await app.inject({ method: 'GET', url: '/nexiste/pas' });
    expect(r.statusCode).toBe(404);
  });

  it('le 401 sort dans la langue de la requête, avec sa corrélation', async () => {
    const r = await app.inject({
      method: 'GET',
      url: '/essai/fermee',
      headers: { 'accept-language': 'mg', 'x-correlation-id': 'corr-f010' },
    });
    expect(r.statusCode).toBe(401);
    expect(r.json()).toMatchObject({ correlation: 'corr-f010' });
  });
});

describe('D4 — une route « invite »', () => {
  it('passe avec un jeton invité valide, et pose req.invite', async () => {
    const jeton = await uneSessionInvitee();
    const r = await app.inject({
      method: 'POST',
      url: '/essai/invite',
      headers: { 'x-guest-session': jeton },
    });
    expect(r.statusCode).toBe(200);
    expect(vu).toEqual({
      invite: { guestSessionId: await idSession(jeton) },
      identite: null,
    });
  });

  it('passe avec un compte, sans lire le jeton invité', async () => {
    const u = await creerUtilisateur(base.prisma, unEmailNeuf('invite-compte'));
    const s = await ouvrirUneSession(base.prisma, u.id);
    const r = await app.inject({
      method: 'POST',
      url: '/essai/invite',
      headers: { ...enTeteBearer(s.jetonAcces), 'x-guest-session': 'n’importe quoi' },
    });
    expect(r.statusCode).toBe(200);
    expect(vu?.invite).toBeNull();
  });

  it('un jeton de compte refusé ne bascule pas en invité', async () => {
    const jeton = await uneSessionInvitee();
    const r = await app.inject({
      method: 'POST',
      url: '/essai/invite',
      headers: { authorization: 'Bearer perime', 'x-guest-session': jeton },
    });
    expect(r.statusCode).toBe(401);
  });

  it.each([
    ['sans rien', {}],
    ['un jeton mal formé', { 'x-guest-session': 'court' }],
    ['un jeton bien formé mais inconnu', { 'x-guest-session': 'A'.repeat(43) }],
  ])('refuse %s', async (_nom, headers) => {
    const r = await app.inject({ method: 'POST', url: '/essai/invite', headers });
    expect(r.statusCode).toBe(401);
  });

  it('refuse une session expirée', async () => {
    const { jeton } = await creerSessionInvitee(
      base.prisma,
      Date.now() - guest.GUEST_SESSION_TTL_MS - 1000,
    );
    const r = await app.inject({
      method: 'POST',
      url: '/essai/invite',
      headers: { 'x-guest-session': jeton },
    });
    expect(r.statusCode).toBe(401);
  });

  it('refuse une session déjà reprise par un compte', async () => {
    const jeton = await uneSessionInvitee();
    const u = await creerUtilisateur(base.prisma, unEmailNeuf('reprise'));
    await rattacherInvite(base.prisma, jeton, u.id);
    const r = await app.inject({
      method: 'POST',
      url: '/essai/invite',
      headers: { 'x-guest-session': jeton },
    });
    expect(r.statusCode).toBe(401);
  });
});

describe('POST /invites', () => {
  it('rend 201, un jeton de 43 caractères et une échéance à 24 h', async () => {
    const avant = Date.now();
    const r = await app.inject({
      method: 'POST',
      url: guest.PATHS.invites,
      remoteAddress: nouvelleAdresse(),
    });
    expect(r.statusCode).toBe(201);
    const corps = guest.GuestSessionResponseSchema.parse(r.json());
    expect(corps.expiresAt).toBeGreaterThanOrEqual(avant + guest.GUEST_SESSION_TTL_MS);
    expect(corps.expiresAt).toBeLessThanOrEqual(Date.now() + guest.GUEST_SESSION_TTL_MS);
  });

  it('la base garde l’empreinte, jamais le jeton', async () => {
    const jeton = await uneSessionInvitee();
    const { rows } = await base.proprietaire.query<{ n: string }>(
      `SELECT count(*) AS n FROM guest_session WHERE token_hash = $1`,
      [jeton],
    );
    expect(rows[0]!.n).toBe('0');
    await expect(idSession(jeton)).resolves.toEqual(expect.any(String));
  });

  it('D7 — au-delà du plafond par adresse, 429', async () => {
    const adresse = nouvelleAdresse();
    for (let i = 0; i < PLAFOND_INVITE_IP.max; i += 1) {
      const r = await app.inject({
        method: 'POST',
        url: guest.PATHS.invites,
        remoteAddress: adresse,
      });
      expect(r.statusCode).toBe(201);
    }
    const r = await app.inject({
      method: 'POST',
      url: guest.PATHS.invites,
      remoteAddress: adresse,
    });
    expect(r.statusCode).toBe(429);
  });
});

describe('RI-4 — le rattachement à l’ouverture de session', () => {
  it('le code vérifié reprend les réservations vivantes, et seulement elles', async () => {
    const jeton = await uneSessionInvitee();
    const active = await reserverEnInvite(jeton, 'active');
    const enFile = await reserverEnInvite(jeton, 'queued');
    const expiree = await reserverEnInvite(jeton, 'expired');

    const r = await verifierAvec(unEmailNeuf('reprise'), { guestToken: jeton });
    expect(r.statusCode).toBe(200);
    const corps = r.json<{ guestReservationsAttached: number; user: { id: string } }>();
    expect(corps.guestReservationsAttached).toBe(2);

    const lignes = await base.prisma.reservation.findMany({
      where: { id: { in: [active, enFile, expiree] } },
      select: { id: true, userId: true, guestSessionId: true },
    });
    const parId = new Map(lignes.map((l) => [l.id, l]));
    expect(parId.get(active)).toMatchObject({ userId: corps.user.id, guestSessionId: null });
    expect(parId.get(enFile)).toMatchObject({ userId: corps.user.id, guestSessionId: null });
    // L'historique garde son porteur d'origine.
    expect(parId.get(expiree)).toMatchObject({ userId: null });

    const session = await base.prisma.guestSession.findUniqueOrThrow({
      where: { id: await idSession(jeton) },
    });
    expect(session.attachedUserId).toBe(corps.user.id);
    expect(session.attachedAt).toBeInstanceOf(Date);
  });

  it('sans jeton, la réponse n’annonce rien', async () => {
    const r = await verifierAvec(unEmailNeuf('sans'));
    expect(r.statusCode).toBe(200);
    expect(r.json()).not.toHaveProperty('guestReservationsAttached');
  });

  it('RI-5 — un jeton inconnu rend 0 et la session s’ouvre quand même', async () => {
    const r = await verifierAvec(unEmailNeuf('inconnu'), { guestToken: 'B'.repeat(43) });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ guestReservationsAttached: 0, token: expect.any(String) });
  });

  it('RI-6 — un jeton déjà repris ne resert pas', async () => {
    const jeton = await uneSessionInvitee();
    await reserverEnInvite(jeton);
    const premiere = await verifierAvec(unEmailNeuf('une'), { guestToken: jeton });
    expect(premiere.json()).toMatchObject({ guestReservationsAttached: 1 });
    const seconde = await verifierAvec(unEmailNeuf('deux'), { guestToken: jeton });
    expect(seconde.json()).toMatchObject({ guestReservationsAttached: 0 });
  });

  it('un jeton mal formé est un 400 — et le code n’est pas consommé', async () => {
    const email = unEmailNeuf('forme');
    const r = await verifierAvec(email, { guestToken: 'court' });
    expect(r.statusCode).toBe(400);
    const otp = await base.prisma.otpCode.findFirstOrThrow({ where: { email } });
    expect(otp.consumedAt).toBeNull();
  });

  it('la connexion par mot de passe rattache aussi', async () => {
    const email = unEmailNeuf('mdp');
    const motDePasse = 'un-mot-de-passe-solide';
    await base.prisma.user.create({
      data: {
        email,
        passwordFingerprint: createHash('sha256').update(motDePasse).digest('hex'),
      },
    });
    const jeton = await uneSessionInvitee();
    await reserverEnInvite(jeton);
    const r = await app.inject({
      method: 'POST',
      url: '/identite/connexion',
      payload: { email, password: motDePasse, guestToken: jeton },
    });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ guestReservationsAttached: 1 });
  });

  it('deux rattachements simultanés du même jeton : un seul gagne', async () => {
    const jeton = await uneSessionInvitee();
    await reserverEnInvite(jeton);
    await reserverEnInvite(jeton);
    const a = await creerUtilisateur(base.prisma, unEmailNeuf('a'));
    const b = await creerUtilisateur(base.prisma, unEmailNeuf('b'));
    const resultats = await Promise.all([
      rattacherInvite(base.prisma, jeton, a.id),
      rattacherInvite(base.prisma, jeton, b.id),
    ]);
    // L'un rattache les deux ; l'autre trouve la session reprise : `null`.
    expect(resultats.filter((r) => r === 2)).toHaveLength(1);
    expect(resultats.filter((r) => r === null)).toHaveLength(1);
    const porteurs = await base.prisma.reservation.findMany({
      where: { userId: { in: [a.id, b.id] } },
      select: { userId: true },
    });
    expect(new Set(porteurs.map((p) => p.userId)).size).toBe(1);
  });
});
