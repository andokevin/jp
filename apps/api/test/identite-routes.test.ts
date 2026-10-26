/**
 * F0.1 — /identite/otp/emettre : routes wired through Fastify.
 *
 * These tests inject HTTP requests into the real Fastify app — same hooks,
 * same error handler, same middlewares as production. What they add over
 * the service tests is the outer shell : the Idempotency-Key header
 * handling, the status codes, the way an error becomes an HTTP response.
 *
 * The RB10 invariants themselves are tested exhaustively in
 * plateforme.test.ts against `executerUneSeuleFois` in isolation ; here
 * we only prove the WIRING — that this route actually goes through it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { creerServeur } from '../src/plateforme/serveur.js';
import { enregistrerRoutes } from '../src/modules/identite/routes.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import {
  creerUtilisateur,
  poserOtp,
  unEmailNeuf as unEmailBrut,
  ouvrirUneSession,
  enTeteBearer,
} from './fixtures.js';
import { marquerReverifiee } from '../src/plateforme/auth.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false, // Silence Fastify request logs — the test output is the signal.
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

/**
 * A fresh UUID per test call — that's what a real client does. Two calls to
 * this helper produce TWO independent idempotency scopes.
 */
function uneCle(): string {
  return crypto.randomUUID();
}

/** Local alias : keep the `route-` prefix so failing rows are easy to locate. */
function unEmailNeuf(): string {
  return unEmailBrut('route');
}

describe('POST /identite/otp/emettre', () => {
  it('nominal : returns 202 with { ok, expiresInS }', async () => {
    const email = unEmailNeuf();
    const cle = uneCle();

    const reponse = await app.inject({
      method: 'POST',
      url: '/identite/otp/emettre',
      headers: { 'Idempotency-Key': cle, 'Content-Type': 'application/json' },
      payload: { email, purpose: 'signup' },
    });

    expect(reponse.statusCode).toBe(202);
    const corps = reponse.json();
    expect(corps).toEqual({ ok: true, expiresInS: expect.any(Number) });
  });

  it('missing Idempotency-Key : returns 400 CLE_IDEMPOTENCE_MANQUANTE', async () => {
    // The header omission — the exact defect this validation catches.
    const reponse = await app.inject({
      method: 'POST',
      url: '/identite/otp/emettre',
      headers: { 'Content-Type': 'application/json' },
      payload: { email: unEmailNeuf(), purpose: 'signup' },
    });

    expect(reponse.statusCode).toBe(400);
    expect(reponse.json()).toMatchObject({ code: 'CLE_IDEMPOTENCE_MANQUANTE' });
  });

  it('malformed Idempotency-Key : same 400 CLE_IDEMPOTENCE_MANQUANTE', async () => {
    // The Zod schema requires min 16, max 128 chars. "abc" trips the same
    // error as an absent header — from the caller's perspective they're
    // the same defect : "no valid key was supplied".
    const reponse = await app.inject({
      method: 'POST',
      url: '/identite/otp/emettre',
      headers: { 'Idempotency-Key': 'abc', 'Content-Type': 'application/json' },
      payload: { email: unEmailNeuf(), purpose: 'signup' },
    });

    expect(reponse.statusCode).toBe(400);
    expect(reponse.json()).toMatchObject({ code: 'CLE_IDEMPOTENCE_MANQUANTE' });
  });

  it('same key, same body : the second call returns the SAME response WITHOUT re-executing', async () => {
    // The proof that "without re-executing" holds : only ONE OTP row appears
    // in the database. If the service ran twice, we'd see two.
    const email = unEmailNeuf();
    await creerUtilisateur(base.prisma, email); // login branch = OTP created
    const cle = uneCle();
    const body = { email, purpose: 'login' as const };

    const premier = await app.inject({
      method: 'POST',
      url: '/identite/otp/emettre',
      headers: { 'Idempotency-Key': cle, 'Content-Type': 'application/json' },
      payload: body,
    });
    const rejeu = await app.inject({
      method: 'POST',
      url: '/identite/otp/emettre',
      headers: { 'Idempotency-Key': cle, 'Content-Type': 'application/json' },
      payload: body,
    });

    expect(premier.statusCode).toBe(202);
    expect(rejeu.statusCode).toBe(202);
    expect(rejeu.json()).toEqual(premier.json());

    const codes = await base.prisma.otpCode.findMany({ where: { email } });
    expect(codes).toHaveLength(1);
  });

  it('same key, DIFFERENT body : 422 CLE_IDEMPOTENCE_REUTILISEE', async () => {
    // The nasty case : a buggy client would receive the response for a
    // DIFFERENT operation. Refused rather than served wrong data.
    const cle = uneCle();

    await app.inject({
      method: 'POST',
      url: '/identite/otp/emettre',
      headers: { 'Idempotency-Key': cle, 'Content-Type': 'application/json' },
      payload: { email: unEmailNeuf(), purpose: 'signup' },
    });

    const rejeu = await app.inject({
      method: 'POST',
      url: '/identite/otp/emettre',
      headers: { 'Idempotency-Key': cle, 'Content-Type': 'application/json' },
      payload: { email: unEmailNeuf(), purpose: 'signup' }, // Different email.
    });

    expect(rejeu.statusCode).toBe(422);
    expect(rejeu.json()).toMatchObject({ code: 'CLE_IDEMPOTENCE_REUTILISEE' });
  });

  it('a legitimate replay does NOT consume rate-limit quota (the reason for placing the limiter inside)', async () => {
    // What we prove : within the idempotency window, the same email can hit
    // the endpoint five times with the SAME key and stay under the quota,
    // because only the first call reaches the limiter.
    //
    // This is what would break if we naively wrapped the whole handler
    // OUTSIDE `executerUneSeuleFois` — a flaky mobile connection retrying
    // twice would eat two of the user's five allowed attempts per window.
    const email = unEmailNeuf();
    await creerUtilisateur(base.prisma, email);
    const cle = uneCle();
    const body = { email, purpose: 'login' as const };

    // Ten replays of the SAME (key, body). All should succeed with 202.
    for (let i = 0; i < 10; i++) {
      const r = await app.inject({
        method: 'POST',
        url: '/identite/otp/emettre',
        headers: { 'Idempotency-Key': cle, 'Content-Type': 'application/json' },
        payload: body,
      });
      expect(r.statusCode).toBe(202);
    }

    // Still only ONE OTP row : the service really ran once.
    const codes = await base.prisma.otpCode.findMany({ where: { email } });
    expect(codes).toHaveLength(1);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // POST /identite/otp/verifier
  // ═══════════════════════════════════════════════════════════════════════════

  describe('POST /identite/otp/verifier', () => {
    it('nominal : returns 200 with a session token for a fresh account', async () => {
      const email = unEmailNeuf();
      const code = '123456';
      await poserOtp(base.prisma, email, code);

      const reponse = await app.inject({
        method: 'POST',
        url: '/identite/otp/verifier',
        headers: { 'Idempotency-Key': uneCle(), 'Content-Type': 'application/json' },
        payload: { email, code, firstName: 'Hanta', language: 'fr' },
      });

      expect(reponse.statusCode).toBe(200);
      const corps = reponse.json();
      expect(corps.token).toBeTruthy();
      expect(corps.user).toMatchObject({ email, isNew: true });
    });

    it('missing Idempotency-Key : returns 400 CLE_IDEMPOTENCE_MANQUANTE', async () => {
      const reponse = await app.inject({
        method: 'POST',
        url: '/identite/otp/verifier',
        headers: { 'Content-Type': 'application/json' },
        payload: { email: unEmailNeuf(), code: '000000', language: 'fr' },
      });

      expect(reponse.statusCode).toBe(400);
      expect(reponse.json()).toMatchObject({ code: 'CLE_IDEMPOTENCE_MANQUANTE' });
    });

    it('same key, same body : the replay returns the SAME token WITHOUT re-consuming the OTP', async () => {
      // The scenario that matters most for THIS route. Without idempotency, a
      // transport replay of a successful verify would see the OTP already
      // consumed and throw OTP_EXPIRE — the user would be told their code
      // failed AFTER it had actually worked.
      const email = unEmailNeuf();
      const code = '234567';
      await poserOtp(base.prisma, email, code);
      const cle = uneCle();
      const payload = { email, code, firstName: 'Miora', language: 'fr' };

      const premier = await app.inject({
        method: 'POST',
        url: '/identite/otp/verifier',
        headers: { 'Idempotency-Key': cle, 'Content-Type': 'application/json' },
        payload,
      });
      const rejeu = await app.inject({
        method: 'POST',
        url: '/identite/otp/verifier',
        headers: { 'Idempotency-Key': cle, 'Content-Type': 'application/json' },
        payload,
      });

      expect(premier.statusCode).toBe(200);
      expect(rejeu.statusCode).toBe(200);
      // Same body byte-for-byte — including the same token. That's the point :
      // the caller received one valid session, not two ambiguous ones.
      expect(rejeu.json()).toEqual(premier.json());

      // Exactly ONE user row created — the service ran once.
      const utilisateurs = await base.prisma.user.findMany({ where: { email } });
      expect(utilisateurs).toHaveLength(1);
    });

    it('same key, DIFFERENT body : 422 CLE_IDEMPOTENCE_REUTILISEE', async () => {
      // Two verify attempts with the same key but different codes — the
      // second is refused before it can even try the OTP, because it CANNOT
      // be interpreted as a retry of the first.
      const email = unEmailNeuf();
      await poserOtp(base.prisma, email, '345678');
      const cle = uneCle();

      await app.inject({
        method: 'POST',
        url: '/identite/otp/verifier',
        headers: { 'Idempotency-Key': cle, 'Content-Type': 'application/json' },
        payload: { email, code: '345678', language: 'fr' },
      });

      const rejeu = await app.inject({
        method: 'POST',
        url: '/identite/otp/verifier',
        headers: { 'Idempotency-Key': cle, 'Content-Type': 'application/json' },
        payload: { email, code: '999999', language: 'fr' }, // Different code.
      });

      expect(rejeu.statusCode).toBe(422);
      expect(rejeu.json()).toMatchObject({ code: 'CLE_IDEMPOTENCE_REUTILISEE' });
    });

    it('wrong code : releases the key so the caller can retry with a new key', async () => {
      // The subtlety of executerUneSeuleFois : when the wrapped action throws,
      // the key is DELETED. Otherwise a first wrong-code attempt would poison
      // the key : the user retries (with the same key), the fingerprint of the
      // corrected body differs, we'd return CLE_IDEMPOTENCE_REUTILISEE for
      // what is really a legitimate second attempt.
      //
      // What we prove : a fresh key with the right code after a wrong-code
      // attempt goes through. And, as a bonus, the wrong-code attempt does
      // return OTP_INVALIDE with a proper attempts counter.
      const email = unEmailNeuf();
      await poserOtp(base.prisma, email, '456789');

      const mauvais = await app.inject({
        method: 'POST',
        url: '/identite/otp/verifier',
        headers: { 'Idempotency-Key': uneCle(), 'Content-Type': 'application/json' },
        payload: { email, code: '000000', language: 'fr' },
      });
      expect(mauvais.statusCode).toBe(400);
      expect(mauvais.json()).toMatchObject({ code: 'OTP_INVALIDE' });

      // Fresh key, correct code — must succeed. The OTP was NOT consumed by
      // the wrong-code attempt (that's a service-level invariant, tested in
      // identite-service.test.ts), so it's still there for us.
      const bon = await app.inject({
        method: 'POST',
        url: '/identite/otp/verifier',
        headers: { 'Idempotency-Key': uneCle(), 'Content-Type': 'application/json' },
        payload: { email, code: '456789', firstName: 'Ony', language: 'fr' },
      });
      expect(bon.statusCode).toBe(200);
      expect(bon.json().user.email).toBe(email);
    });

    it('replay after OTP expiry : still returns the cached success (safer than re-checking)', async () => {
      // A more subtle case : the first request succeeded (OTP consumed, session
      // opened). Days later, the same key is replayed. The OTP is long gone
      // from any active-lookup window, but the RECORDED response is still there
      // (CONSERVATION_MS = 24 h). We must return the cached response, not go
      // hunt for an OTP that no longer exists.
      //
      // This is the whole point of idempotency being a REPLAY of a response,
      // not a REPEAT of the operation.
      const email = unEmailNeuf();
      const code = '567890';
      await poserOtp(base.prisma, email, code);
      const cle = uneCle();
      const payload = { email, code, firstName: 'Naina', language: 'fr' };

      const premier = await app.inject({
        method: 'POST',
        url: '/identite/otp/verifier',
        headers: { 'Idempotency-Key': cle, 'Content-Type': 'application/json' },
        payload,
      });
      expect(premier.statusCode).toBe(200);

      // Simulate time passing : we EXPLICITLY expire the OTP in the DB.
      // No date-mocking library needed — the DB is our clock.
      await base.prisma.otpCode.updateMany({
        where: { email },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });

      const rejeu = await app.inject({
        method: 'POST',
        url: '/identite/otp/verifier',
        headers: { 'Idempotency-Key': cle, 'Content-Type': 'application/json' },
        payload,
      });
      expect(rejeu.statusCode).toBe(200);
      expect(rejeu.json()).toEqual(premier.json());
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// F0.2 — les cinq routes de session
// ═══════════════════════════════════════════════════════════════════════════

/** Un compte neuf, avec une session ouverte dessus. */
async function unCompteConnecte(device = 'Tecno Spark 8') {
  const utilisateur = await creerUtilisateur(base.prisma, unEmailNeuf());
  const session = await ouvrirUneSession(base.prisma, utilisateur.id, device);
  return { utilisateur, session };
}

describe('POST /identite/rafraichir', () => {
  it('rend un couple neuf, et AUCUN profil', async () => {
    const { session } = await unCompteConnecte();

    const reponse = await app.inject({
      method: 'POST',
      url: '/identite/rafraichir',
      payload: { jetonRafraichissement: session.jetonRafraichissement },
    });

    expect(reponse.statusCode).toBe(200);
    const corps = reponse.json();
    expect(corps.jetonRafraichissement.startsWith('v1.2.')).toBe(true);
    expect(corps.sessionId).toBe(session.sessionId);
    // Transporter le profil toutes les quinze minutes est un coût réseau pur
    // sur une connexion lente (§8.1).
    expect(corps.user).toBeUndefined();
  });

  it('un jeton mal formé rend 401 et NON 400', async () => {
    // Un 400 dirait à un attaquant que sa chaîne n'a même pas la bonne forme.
    const reponse = await app.inject({
      method: 'POST',
      url: '/identite/rafraichir',
      payload: { jetonRafraichissement: 'pas-un-jeton' },
    });
    expect(reponse.statusCode).toBe(401);
    expect(reponse.json().code).toBe('NON_AUTHENTIFIE');
  });

  it('un rejeu hors grâce rend 401 REJEU_DETECTE — le seul échec différencié', async () => {
    const { session } = await unCompteConnecte();
    await app.inject({
      method: 'POST',
      url: '/identite/rafraichir',
      payload: { jetonRafraichissement: session.jetonRafraichissement },
    });

    await base.prisma.session.update({
      where: { id: session.sessionId },
      data: { graceUntil: new Date(Date.now() - 1000) },
    });

    const reponse = await app.inject({
      method: 'POST',
      url: '/identite/rafraichir',
      payload: { jetonRafraichissement: session.jetonRafraichissement },
    });
    expect(reponse.statusCode).toBe(401);
    expect(reponse.json().code).toBe('REJEU_DETECTE');
  });
});

describe('GET /identite/sessions', () => {
  it('liste les appareils, marque le courant, et n’expose AUCUNE adresse IP', async () => {
    const { utilisateur, session } = await unCompteConnecte('Tecno Spark 8');
    await ouvrirUneSession(base.prisma, utilisateur.id, 'Navigateur Chrome');

    const reponse = await app.inject({
      method: 'GET',
      url: '/identite/sessions',
      headers: enTeteBearer(session.jetonAcces),
    });

    expect(reponse.statusCode).toBe(200);
    const { sessions } = reponse.json();
    expect(sessions).toHaveLength(2);

    // La courante d'abord (§8.2).
    expect(sessions[0].courante).toBe(true);
    expect(sessions[0].id).toBe(session.sessionId);
    expect(sessions[0].appareil).toBe('Tecno Spark 8');

    // RG-7 — l'adresse IP ne sort jamais.
    for (const s of sessions) {
      expect(Object.keys(s)).not.toContain('adresseIp');
      expect(Object.keys(s)).not.toContain('ipAddress');
    }
  });

  it('sans jeton, 401', async () => {
    const reponse = await app.inject({ method: 'GET', url: '/identite/sessions' });
    expect(reponse.statusCode).toBe(401);
  });

  it('ne montre QUE les sessions du compte connecté', async () => {
    const a = await unCompteConnecte();
    const b = await unCompteConnecte();

    const reponse = await app.inject({
      method: 'GET',
      url: '/identite/sessions',
      headers: enTeteBearer(a.session.jetonAcces),
    });

    const { sessions } = reponse.json();
    expect(sessions.map((s: { id: string }) => s.id)).not.toContain(b.session.sessionId);
  });
});

describe('DELETE /identite/sessions/:id', () => {
  it('hors fenêtre de confiance : 403 REVERIFICATION_REQUISE, et ne révoque RIEN', async () => {
    const { utilisateur, session } = await unCompteConnecte();
    const autre = await ouvrirUneSession(base.prisma, utilisateur.id);

    const reponse = await app.inject({
      method: 'DELETE',
      url: `/identite/sessions/${autre.sessionId}`,
      headers: enTeteBearer(session.jetonAcces),
    });

    expect(reponse.statusCode).toBe(403);
    expect(reponse.json().code).toBe('REVERIFICATION_REQUISE');

    const intacte = await base.prisma.session.findUniqueOrThrow({
      where: { id: autre.sessionId },
    });
    expect(intacte.revokedAt).toBeNull();
  });

  it('dans la fenêtre : 204, et l’appareil coupé ne passe plus', async () => {
    const { utilisateur, session } = await unCompteConnecte();
    const autre = await ouvrirUneSession(base.prisma, utilisateur.id);
    await marquerReverifiee(base.prisma, session.sessionId);

    const reponse = await app.inject({
      method: 'DELETE',
      url: `/identite/sessions/${autre.sessionId}`,
      headers: enTeteBearer(session.jetonAcces),
    });
    expect(reponse.statusCode).toBe(204);

    // Immédiat, sans attendre l'expiration d'un quelconque jeton (RG-5).
    const apres = await app.inject({
      method: 'GET',
      url: '/identite/sessions',
      headers: enTeteBearer(autre.jetonAcces),
    });
    expect(apres.statusCode).toBe(401);
  });

  it('la session d’un autre compte rend 404, pas 403', async () => {
    // Un 403 confirmerait que l'identifiant existe (§8.4).
    const a = await unCompteConnecte();
    const b = await unCompteConnecte();
    await marquerReverifiee(base.prisma, a.session.sessionId);

    const reponse = await app.inject({
      method: 'DELETE',
      url: `/identite/sessions/${b.session.sessionId}`,
      headers: enTeteBearer(a.session.jetonAcces),
    });
    expect(reponse.statusCode).toBe(404);
  });
});

describe('DELETE /identite/sessions', () => {
  it('épargne l’appareil courant et annonce le nombre coupé', async () => {
    const { utilisateur, session } = await unCompteConnecte();
    await ouvrirUneSession(base.prisma, utilisateur.id);
    await ouvrirUneSession(base.prisma, utilisateur.id);
    await marquerReverifiee(base.prisma, session.sessionId);

    const reponse = await app.inject({
      method: 'DELETE',
      url: '/identite/sessions',
      headers: enTeteBearer(session.jetonAcces),
    });

    expect(reponse.statusCode).toBe(200);
    expect(reponse.json()).toEqual({ revoquees: 2 });

    // RG-8 — purger ses vieux téléphones ne renvoie pas à l'écran de connexion.
    const encore = await app.inject({
      method: 'GET',
      url: '/identite/sessions',
      headers: enTeteBearer(session.jetonAcces),
    });
    expect(encore.statusCode).toBe(200);
    expect(encore.json().sessions).toHaveLength(1);
  });
});

describe('POST /identite/deconnexion', () => {
  it('coupe la session de cet appareil, et elle seule ; rejouée : 401', async () => {
    const { utilisateur, session } = await unCompteConnecte();
    const autre = await ouvrirUneSession(base.prisma, utilisateur.id);

    const reponse = await app.inject({
      method: 'POST',
      url: '/identite/deconnexion',
      headers: enTeteBearer(session.jetonAcces),
    });
    expect(reponse.statusCode).toBe(204);

    const coupee = await base.prisma.session.findUniqueOrThrow({
      where: { id: session.sessionId },
    });
    expect(coupee.revokedReason).toBe('deconnexion');
    // Sans preuve d'identité récente, et l'autre appareil reste connecté.
    const ailleurs = await app.inject({
      method: 'GET',
      url: '/identite/sessions',
      headers: enTeteBearer(autre.jetonAcces),
    });
    expect(ailleurs.statusCode).toBe(200);

    const encore = await app.inject({
      method: 'POST',
      url: '/identite/deconnexion',
      headers: enTeteBearer(session.jetonAcces),
    });
    expect(encore.statusCode).toBe(401);
  });
});

describe('POST /identite/reverifier', () => {
  it('un compte SANS mot de passe se re-vérifie par code', async () => {
    // Le cas courant, pas l'exception : un compte ouvert par code ou par
    // Google n'a jamais choisi de mot de passe (§5.8).
    const utilisateur = await creerUtilisateur(base.prisma, unEmailNeuf());
    const session = await ouvrirUneSession(base.prisma, utilisateur.id);
    await poserOtp(base.prisma, utilisateur.email, '123456');

    const reponse = await app.inject({
      method: 'POST',
      url: '/identite/reverifier',
      headers: enTeteBearer(session.jetonAcces),
      payload: { code: '123456' },
    });

    expect(reponse.statusCode).toBe(200);
    expect(reponse.json().confianceJusquA).toBeGreaterThan(Date.now());
  });

  it('un mauvais code rend 401 IDENTIFIANTS_INCORRECTS', async () => {
    const utilisateur = await creerUtilisateur(base.prisma, unEmailNeuf());
    const session = await ouvrirUneSession(base.prisma, utilisateur.id);
    await poserOtp(base.prisma, utilisateur.email, '123456');

    const reponse = await app.inject({
      method: 'POST',
      url: '/identite/reverifier',
      headers: enTeteBearer(session.jetonAcces),
      payload: { code: '999999' },
    });
    expect(reponse.statusCode).toBe(401);
    expect(reponse.json().code).toBe('IDENTIFIANTS_INCORRECTS');
  });

  it('la preuve n’est pas redemandée pour une seconde coupure faite dans la foulée', async () => {
    const { utilisateur, session } = await unCompteConnecte();
    const un = await ouvrirUneSession(base.prisma, utilisateur.id);
    const deux = await ouvrirUneSession(base.prisma, utilisateur.id);
    await poserOtp(base.prisma, utilisateur.email, '123456');

    await app.inject({
      method: 'POST',
      url: '/identite/reverifier',
      headers: enTeteBearer(session.jetonAcces),
      payload: { code: '123456' },
    });

    for (const cible of [un, deux]) {
      const reponse = await app.inject({
        method: 'DELETE',
        url: `/identite/sessions/${cible.sessionId}`,
        headers: enTeteBearer(session.jetonAcces),
      });
      expect(reponse.statusCode).toBe(204);
    }
  });

  it('refuse un corps qui porte À LA FOIS un mot de passe et un code', async () => {
    const { session } = await unCompteConnecte();
    const reponse = await app.inject({
      method: 'POST',
      url: '/identite/reverifier',
      headers: enTeteBearer(session.jetonAcces),
      payload: { motDePasse: 'motdepasse123', code: '123456' },
    });
    expect(reponse.statusCode).toBe(400);
  });
});
