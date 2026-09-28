/** F0.15 — changement d'adresse email. Spec : docs/specs/F0.15-changement-email.md */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { emailChange } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { enregistrerRoutes } from '../src/modules/identite/routes.js';
import { changementEmail, cleCodeChangement } from '../src/modules/identite/changementEmail.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, poserOtp, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutes(f, db),
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

async function connectee() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('avant') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { u, entetes: enTeteBearer(s.jetonAcces), sessionId: s.sessionId };
}

const appel = (
  entetes: Record<string, string>,
  url: string,
  payload?: unknown,
  method: 'GET' | 'POST' = 'POST',
) =>
  app.inject({
    method,
    url,
    headers: entetes,
    ...(payload !== undefined ? { payload: payload as Record<string, unknown> } : {}),
  });

const demandeDe = (userId: string) =>
  base.prisma.emailChangeRequest.findFirstOrThrow({
    where: { userId },
    orderBy: { creeLe: 'desc' },
  });

/** Les trois premiers pas, jusqu'à « code envoyé à la nouvelle ». */
async function jusquAuPas3(c: Awaited<ReturnType<typeof connectee>>, nouvelle: string) {
  expect((await appel(c.entetes, emailChange.PATHS.changement)).statusCode).toBe(202);
  const d = await demandeDe(c.u.id);
  await poserOtp(base.prisma, cleCodeChangement(d.id, 'ancienne'), '111111');
  expect((await appel(c.entetes, emailChange.PATHS.ancienne, { code: '111111' })).statusCode).toBe(
    200,
  );
  const r = await appel(c.entetes, emailChange.PATHS.nouvelle, { newEmail: nouvelle });
  expect(r.statusCode).toBe(202);
  await poserOtp(base.prisma, cleCodeChangement(d.id, 'nouvelle', nouvelle), '222222');
  return { d, reponseNouvelle: r.json() };
}

describe('F0.15 — le parcours (RE-1)', () => {
  it('ancienne, nouvelle, bascule : adresse changée, ancienne prévenue, audit avant/après + IP', async () => {
    const c = await connectee();
    const nouvelle = unEmailNeuf('apres');
    const { d } = await jusquAuPas3(c, nouvelle);

    const lu = await appel(c.entetes, emailChange.PATHS.changement, undefined, 'GET');
    expect(emailChange.EmailChangeStateSchema.parse(lu.json())).toMatchObject({
      email: c.u.email,
      request: { step: 'old_verified', newEmail: nouvelle },
    });

    const r = await appel(c.entetes, emailChange.PATHS.confirmer, { code: '222222' });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ email: nouvelle });

    const u = await base.prisma.user.findUniqueOrThrow({ where: { id: c.u.id } });
    expect(u.email).toBe(nouvelle);
    expect(u.emailVerifiedAt).toBeInstanceOf(Date);
    expect(await demandeDe(c.u.id)).toMatchObject({ id: d.id, etape: 'completed' });

    // RE-5 / D5 — l'avertissement attend, vers l'ANCIENNE adresse.
    const n = await base.prisma.notification.findFirstOrThrow({
      where: { recipientId: c.u.id, type: 'securite.email_change' },
    });
    expect(n).toMatchObject({ channel: 'email', status: 'pending' });
    expect((n.data as { adresse: string }).adresse).toBe(c.u.email);
    expect(n.body).toContain(nouvelle);
    // Revue C3 — le lien n'est pas dans le corps.
    expect(n.body).not.toContain('jeton=');

    // RE-7 / CA4 — avant, après, et l'adresse IP.
    const a = await base.prisma.auditLog.findFirstOrThrow({
      where: { targetId: c.u.id, action: 'identite.email.change' },
    });
    expect(a.before).toEqual({ email: c.u.email });
    expect(a.after).toEqual({ email: nouvelle });
    expect(a.ipAddress).not.toBeNull();

    // D6 — la session qui a fait le changement reste ouverte.
    const s = await base.prisma.session.findUniqueOrThrow({ where: { id: c.sessionId } });
    expect(s.revokedAt).toBeNull();
  });

  it('D2 — reprendre : GET rend le pas en cours, null sans demande', async () => {
    const c = await connectee();
    expect((await appel(c.entetes, emailChange.PATHS.changement, undefined, 'GET')).json()).toEqual(
      { email: c.u.email, request: null },
    );
    await appel(c.entetes, emailChange.PATHS.changement);
    const lu = (await appel(c.entetes, emailChange.PATHS.changement, undefined, 'GET')).json();
    expect(lu.request).toMatchObject({ step: 'requested', newEmail: null });
  });

  it('sans session : 401', async () => {
    expect(
      (await app.inject({ method: 'POST', url: emailChange.PATHS.changement })).statusCode,
    ).toBe(401);
  });
});

describe('F0.15 — les codes ne se mélangent pas (RE-2)', () => {
  it('le code de l’ancienne rejoué au dernier pas : refusé', async () => {
    const c = await connectee();
    const { d } = await jusquAuPas3(c, unEmailNeuf('n'));
    await poserOtp(base.prisma, cleCodeChangement(d.id, 'ancienne'), '333333');
    const r = await appel(c.entetes, emailChange.PATHS.confirmer, { code: '333333' });
    expect(r.statusCode).toBeGreaterThanOrEqual(400);
    expect((await base.prisma.user.findUniqueOrThrow({ where: { id: c.u.id } })).email).toBe(
      c.u.email,
    );
  });

  it('un code de connexion ordinaire sur la nouvelle adresse : refusé', async () => {
    const c = await connectee();
    const nouvelle = unEmailNeuf('n');
    await jusquAuPas3(c, nouvelle);
    await poserOtp(base.prisma, nouvelle, '444444');
    const r = await appel(c.entetes, emailChange.PATHS.confirmer, { code: '444444' });
    expect(r.json().code).toBe('OTP_INVALIDE');
  });

  it('sauter un pas : CHANGEMENT_ABSENT', async () => {
    const c = await connectee();
    await appel(c.entetes, emailChange.PATHS.changement);
    const r = await appel(c.entetes, emailChange.PATHS.nouvelle, { newEmail: unEmailNeuf('x') });
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('CHANGEMENT_ABSENT');
  });
});

describe('F0.15 — l’adresse prise ne se révèle pas (RE-3, CA5)', () => {
  it('même réponse au pas 3 ; refus neutre seulement après le code', async () => {
    const prise = unEmailNeuf('prise');
    await base.prisma.user.create({ data: { email: prise } });
    const a = await connectee();
    const libre = await jusquAuPas3(a, unEmailNeuf('libre'));
    const b = await connectee();
    const occupee = await jusquAuPas3(b, prise);

    // Mêmes clés, mêmes types : rien ne distingue les deux réponses.
    const forme = (o: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v]));
    expect(forme(occupee.reponseNouvelle)).toEqual(forme(libre.reponseNouvelle));

    const r = await appel(b.entetes, emailChange.PATHS.confirmer, { code: '222222' });
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('EMAIL_INDISPONIBLE');
    expect(r.json().message).not.toMatch(/compte|account|kaonty/i);
    expect((await base.prisma.user.findUniqueOrThrow({ where: { id: b.u.id } })).email).toBe(
      b.u.email,
    );
  });

  it('la même adresse que l’actuelle : 400, rien n’est envoyé', async () => {
    const c = await connectee();
    await appel(c.entetes, emailChange.PATHS.changement);
    const d = await demandeDe(c.u.id);
    await poserOtp(base.prisma, cleCodeChangement(d.id, 'ancienne'), '111111');
    await appel(c.entetes, emailChange.PATHS.ancienne, { code: '111111' });
    const r = await appel(c.entetes, emailChange.PATHS.nouvelle, { newEmail: c.u.email });
    expect(r.statusCode).toBe(400);
  });
});

describe('F0.15 — durée et unicité (RE-4, D7)', () => {
  it('une demande expirée ne s’avance plus', async () => {
    const c = await connectee();
    await appel(c.entetes, emailChange.PATHS.changement);
    const d = await demandeDe(c.u.id);
    await base.prisma.emailChangeRequest.update({
      where: { id: d.id },
      data: { expireLe: new Date(Date.now() - 1000) },
    });
    await poserOtp(base.prisma, cleCodeChangement(d.id, 'ancienne'), '111111');
    const r = await appel(c.entetes, emailChange.PATHS.ancienne, { code: '111111' });
    expect(r.json().code).toBe('CHANGEMENT_ABSENT');
  });

  it('recommencer abandonne la précédente', async () => {
    const c = await connectee();
    await appel(c.entetes, emailChange.PATHS.changement);
    const premiere = await demandeDe(c.u.id);
    await changementEmail.commencer(base.prisma, c.u.id);
    const lue = await base.prisma.emailChangeRequest.findUniqueOrThrow({
      where: { id: premiere.id },
    });
    expect(lue.etape).toBe('abandoned');
  });

  it('deux confirmations simultanées : une seule bascule', async () => {
    const c = await connectee();
    const nouvelle = unEmailNeuf('course');
    await jusquAuPas3(c, nouvelle);
    const [a, b] = await Promise.all([
      changementEmail.confirmer(base.prisma, c.u.id, '222222').then(
        () => 200,
        (e: { statut?: number }) => e.statut ?? 500,
      ),
      changementEmail.confirmer(base.prisma, c.u.id, '222222').then(
        () => 200,
        (e: { statut?: number }) => e.statut ?? 500,
      ),
    ]);
    expect([a, b].filter((x) => x === 200)).toHaveLength(1);
    expect(
      await base.prisma.notification.count({
        where: { recipientId: c.u.id, type: 'securite.email_change' },
      }),
    ).toBe(1);
  });
});

describe('F0.15 — contester (RE-5)', () => {
  async function basculee() {
    const c = await connectee();
    const nouvelle = unEmailNeuf('pirate');
    await jusquAuPas3(c, nouvelle);
    await appel(c.entetes, emailChange.PATHS.confirmer, { code: '222222' });
    const n = await base.prisma.notification.findFirstOrThrow({
      where: { recipientId: c.u.id, type: 'securite.email_change' },
    });
    const lien = (n.data as { lien: string }).lien;
    const jeton = new URL(lien).searchParams.get('jeton')!;
    return { c, nouvelle, jeton };
  }
  const contester = (token: string) =>
    app.inject({ method: 'POST', url: emailChange.PATHS.contester, payload: { token } });

  it('l’adresse revient, toutes les sessions tombent, Google coupé', async () => {
    const { c, jeton } = await basculee();
    await base.prisma.externalIdentity.create({
      data: { userId: c.u.id, fournisseur: 'google', sujetExterne: `sub-${c.u.id}` },
    });
    const r = await contester(jeton);
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ email: c.u.email });

    expect((await base.prisma.user.findUniqueOrThrow({ where: { id: c.u.id } })).email).toBe(
      c.u.email,
    );
    expect(await base.prisma.session.count({ where: { userId: c.u.id, revokedAt: null } })).toBe(0);
    expect(await base.prisma.externalIdentity.count({ where: { userId: c.u.id } })).toBe(0);
    expect((await demandeDe(c.u.id)).etape).toBe('contested');
    expect(
      await base.prisma.auditLog.count({
        where: { targetId: c.u.id, action: 'identite.email.conteste' },
      }),
    ).toBe(1);
  });

  it('un lien ne sert qu’une fois ; inconnu ou mal formé : la même réponse', async () => {
    const { jeton } = await basculee();
    expect((await contester(jeton)).statusCode).toBe(200);
    const deuxieme = await contester(jeton);
    expect(deuxieme.statusCode).toBe(400);
    expect(deuxieme.json().code).toBe('CONTESTATION_INVALIDE');
    expect((await contester('A'.repeat(43))).json().code).toBe('CONTESTATION_INVALIDE');
    expect((await contester('court')).json().code).toBe('CONTESTATION_INVALIDE');
  });

  it('après sept jours : refusé, l’adresse reste', async () => {
    const { c, nouvelle, jeton } = await basculee();
    const d = await demandeDe(c.u.id);
    await base.prisma.emailChangeRequest.update({
      where: { id: d.id },
      data: { contestationJusquau: new Date(Date.now() - 1000) },
    });
    expect((await contester(jeton)).json().code).toBe('CONTESTATION_INVALIDE');
    expect((await base.prisma.user.findUniqueOrThrow({ where: { id: c.u.id } })).email).toBe(
      nouvelle,
    );
  });
});

describe('F0.15 — revue', () => {
  const contester = (token: string) =>
    app.inject({ method: 'POST', url: emailChange.PATHS.contester, payload: { token } });
  async function lienDe(userId: string, nouvelle: string) {
    const n = await base.prisma.notification.findFirstOrThrow({
      where: { recipientId: userId, type: 'securite.email_change', body: { contains: nouvelle } },
    });
    return new URL((n.data as { lien: string }).lien).searchParams.get('jeton')!;
  }
  /** Une bascule complète par le service (sans le débit des routes). */
  async function basculer(userId: string, depuis: string, vers: string) {
    await changementEmail.commencer(base.prisma, userId);
    const d = await demandeDe(userId);
    await poserOtp(base.prisma, cleCodeChangement(d.id, 'ancienne'), '111111');
    await changementEmail.verifierAncienne(base.prisma, userId, '111111');
    await changementEmail.choisirNouvelle(base.prisma, userId, vers);
    await poserOtp(base.prisma, cleCodeChangement(d.id, 'nouvelle', vers), '222222');
    await changementEmail.confirmer(base.prisma, userId, '222222');
    expect((await base.prisma.user.findUniqueOrThrow({ where: { id: userId } })).email).toBe(vers);
    void depuis;
  }

  it('B1 — deux bascules A→B→C : contester le premier lien rend A et ferme le second', async () => {
    const c = await connectee();
    const a = c.u.email;
    const b = unEmailNeuf('b');
    const cc = unEmailNeuf('c');
    await basculer(c.u.id, a, b);
    await basculer(c.u.id, b, cc);
    const premier = await lienDe(c.u.id, b);
    const second = await lienDe(c.u.id, cc);
    expect((await contester(premier)).json()).toEqual({ email: a });
    expect((await contester(second)).json().code).toBe('CONTESTATION_INVALIDE');
    expect((await base.prisma.user.findUniqueOrThrow({ where: { id: c.u.id } })).email).toBe(a);
  });

  it('B2 — l’ancienne adresse est réservée : ni inscription, ni autre compte ne la prend', async () => {
    const c = await connectee();
    const a = c.u.email;
    await basculer(c.u.id, a, unEmailNeuf('b'));
    await poserOtp(base.prisma, a, '555555');
    const inscription = await app.inject({
      method: 'POST',
      url: '/identite/otp/verifier',
      headers: { 'idempotency-key': crypto.randomUUID() },
      payload: { email: a, code: '555555' },
    });
    expect(inscription.json().code).toBe('EMAIL_INDISPONIBLE');

    const autre = await connectee();
    await expect(basculer(autre.u.id, autre.u.email, a)).rejects.toMatchObject({
      code: 'EMAIL_INDISPONIBLE',
    });
  });

  it('C1 — un code reçu pour Y ne bascule pas vers X', async () => {
    const c = await connectee();
    await changementEmail.commencer(base.prisma, c.u.id);
    const d = await demandeDe(c.u.id);
    await poserOtp(base.prisma, cleCodeChangement(d.id, 'ancienne'), '111111');
    await changementEmail.verifierAncienne(base.prisma, c.u.id, '111111');
    const y = unEmailNeuf('y');
    const x = unEmailNeuf('x');
    await changementEmail.choisirNouvelle(base.prisma, c.u.id, y);
    await poserOtp(base.prisma, cleCodeChangement(d.id, 'nouvelle', y), '666666');
    await changementEmail.choisirNouvelle(base.prisma, c.u.id, x);
    await expect(changementEmail.confirmer(base.prisma, c.u.id, '666666')).rejects.toMatchObject({
      // Le dernier code de la clé de X n'est pas celui de Y.
      code: 'OTP_INVALIDE',
    });
    expect((await base.prisma.user.findUniqueOrThrow({ where: { id: c.u.id } })).email).toBe(
      c.u.email,
    );
  });

  it('C2 — l’adresse du compte a changé en route : la demande ne vaut plus', async () => {
    const c = await connectee();
    const nouvelle = unEmailNeuf('n');
    const { d } = await jusquAuPas3(c, nouvelle);
    await base.prisma.user.update({ where: { id: c.u.id }, data: { email: unEmailNeuf('recup') } });
    const r = await appel(c.entetes, emailChange.PATHS.confirmer, { code: '222222' });
    expect(r.json().code).toBe('CHANGEMENT_ABSENT');
    expect(
      (await base.prisma.emailChangeRequest.findUniqueOrThrow({ where: { id: d.id } })).etape,
    ).toBe('old_verified');
  });
});
