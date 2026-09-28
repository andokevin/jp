/** F0.3 — récupération de compte. Spec : docs/specs/F0.3-recuperation.md */
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { auth, recovery } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { enregistrerRoutes } from '../src/modules/identite/routes.js';
import { concordance, type Historique } from '../src/modules/identite/concordance.js';
import {
  cleCodeRecuperation,
  nouveauNumero,
  recuperation,
} from '../src/modules/identite/recuperation.js';
import { depotCompte } from '../src/modules/identite/repository.js';
import { service } from '../src/modules/identite/service.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { ouvrirUneSession, poserOtp, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;
const HEURE = recovery.RECOVERY_ANSWER_DELAY_MS;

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

// ─────────────────────────────────────────────────────────────────────────────
// La règle, sans base
// ─────────────────────────────────────────────────────────────────────────────

const H: Historique = {
  firstName: 'Hantà',
  phones: ['+261341234567'],
  orders: [{ articles: ['Robe wax bleue', 'Sac'], total: 50_000 }],
};

describe('F0.3 — concordance (RR-3)', () => {
  it('prénom + téléphone + commande : acceptée, casse, accents et format ignorés', () => {
    const v = concordance(
      { firstName: 'hanta', phone: '034 12 345 67', lastOrder: 'la robe WAX' },
      H,
    );
    expect(v).toEqual({
      score: 5,
      points: { firstName: true, phone: true, lastOrder: true, amount: false },
      accepted: true,
    });
  });

  it('prénom + montant seuls (score 2) : refusée', () => {
    expect(concordance({ firstName: 'Hanta', amount: 52_000 }, H).accepted).toBe(false);
  });

  it('téléphone + commande sans prénom (score 4, deux preuves) : acceptée', () => {
    expect(
      concordance({ firstName: 'Autre', phone: '+261341234567', lastOrder: 'robe' }, H).accepted,
    ).toBe(true);
  });

  it('le montant concorde à ±20 %, pas au-delà', () => {
    expect(concordance({ firstName: 'x', amount: 60_000 }, H).points.amount).toBe(true);
    expect(concordance({ firstName: 'x', amount: 60_001 }, H).points.amount).toBe(false);
  });

  it('un compte sans commande : refusé même avec prénom et téléphone (score 3)', () => {
    const v = concordance(
      { firstName: 'Hanta', phone: '0341234567', lastOrder: 'robe' },
      { ...H, orders: [] },
    );
    expect(v).toMatchObject({ score: 3, accepted: false });
  });

  it('les mots de moins de 3 lettres et les mots vides ne prouvent rien', () => {
    expect(concordance({ firstName: 'x', lastOrder: 'la de' }, H).points.lastOrder).toBe(false);
    const avecVide = { ...H, orders: [{ articles: ['Robe pour la plage'], total: 1 }] };
    expect(concordance({ firstName: 'x', lastOrder: 'pour avec' }, avecVide).points.lastOrder).toBe(
      false,
    );
  });

  it('B1 — une LISTE de mots ne gagne pas : au plus 4, et la moitié dans un même article', () => {
    const liste = 'robe jupe sac top jean short lamba chemise pantalon basket';
    expect(concordance({ firstName: 'x', lastOrder: liste }, H).points.lastOrder).toBe(false);
    // Quatre mots dont un seul juste : moins de la moitié.
    expect(
      concordance({ firstName: 'x', lastOrder: 'robe jupe jean short' }, H).points.lastOrder,
    ).toBe(false);
    // Deux sur trois, dans le même article : oui.
    expect(concordance({ firstName: 'x', lastOrder: 'robe bleue jean' }, H).points.lastOrder).toBe(
      true,
    );
  });

  it('prénom + téléphone public + montant deviné, sans commande : refusée', () => {
    // Le téléphone ne compte que s'il est celui d'une adresse de LIVRAISON.
    expect(
      concordance({ firstName: 'Hanta', phone: '0341234567', amount: 50_000 }, { ...H, phones: [] })
        .accepted,
    ).toBe(false);
  });

  it('le numéro de dossier a le format du contrat', () => {
    for (let i = 0; i < 50; i += 1) expect(recovery.recoveryNumber.parse(nouveauNumero()));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Avec la base
// ─────────────────────────────────────────────────────────────────────────────

let n = 0;
/** Un compte avec un prénom, un téléphone, et une commande payée de « Robe wax bleue ». */
async function compteAvecHistorique() {
  n += 1;
  const email = unEmailNeuf('recup');
  const u = await base.prisma.user.create({
    data: { email, firstName: 'Hanta', phone: '+261349999999' },
  });
  // Le téléphone qui compte : celui d'une adresse de livraison (RR-3).
  await base.appli.query(
    `INSERT INTO address (id, user_id, label, neighborhood, recipient_phone)
     VALUES (gen_random_uuid(), $1, 'Maison', 'Analamahitsy', '+261341234567')`,
    [u.id],
  );
  const vendeuse = await base.prisma.user.create({ data: { email: unEmailNeuf('vend') } });
  const { rows: shop } = await base.appli.query<{ id: string }>(
    `INSERT INTO shop (id, user_id, name, slug, mobile_money_msisdn)
     VALUES (gen_random_uuid(), $1, 'B', $2, '+261340000009') RETURNING id`,
    [u.id, `s-${Date.now()}-${n}`],
  );
  const { rows: shopV } = await base.appli.query<{ id: string }>(
    `INSERT INTO shop (id, user_id, name, slug) VALUES (gen_random_uuid(), $1, 'V', $2) RETURNING id`,
    [vendeuse.id, `v-${Date.now()}-${n}`],
  );
  const { rows: art } = await base.appli.query<{ id: string }>(
    `INSERT INTO article (id, shop_id, universe_key, name, price_ariary)
     VALUES (gen_random_uuid(), $1, 'mode', 'Robe wax bleue', 50000) RETURNING id`,
    [shopV[0]!.id],
  );
  const { rows: v } = await base.appli.query<{ id: string }>(
    `INSERT INTO variant (id, article_id, stock_quantity) VALUES (gen_random_uuid(), $1, 3) RETURNING id`,
    [art[0]!.id],
  );
  const { rows: o } = await base.appli.query<{ id: string }>(
    `INSERT INTO sales_order (id, numero, buyer_id, status, universe_key, subtotal, total)
     VALUES (gen_random_uuid(), $1, $2, 'delivered', 'mode', 50000, 50000) RETURNING id`,
    [`CMD-${Date.now()}-${n}`, u.id],
  );
  await base.appli.query(
    `INSERT INTO order_line (id, order_id, variant_id, shop_id, quantity, unit_price)
     VALUES (gen_random_uuid(), $1, $2, $3, 1, 50000)`,
    [o[0]!.id, v[0]!.id, shopV[0]!.id],
  );
  return { id: u.id, email, shopId: shop[0]!.id };
}

let ip = 0;
const demander = (corps: Record<string, unknown>) =>
  app.inject({
    method: 'POST',
    url: recovery.PATHS.recuperation,
    remoteAddress: `10.30.${Math.floor(++ip / 250)}.${ip % 250}`,
    payload: corps,
  });

const bonne = (email: string) => ({
  oldEmail: email,
  newEmail: unEmailNeuf('nouvelle'),
  firstName: 'Hanta',
  lastOrder: 'robe wax',
  phone: '+261341234567',
});

/** Fait passer l'échéance d'une demande — le temps, sans attendre une heure. */
async function echoir(numero: string) {
  await base.prisma.passwordRecoveryRequest.update({
    where: { numero },
    data: { reponseLe: new Date(Date.now() - 1000) },
  });
}

const lire = (numero: string) => app.inject({ method: 'GET', url: recovery.recoveryPath(numero) });

describe('F0.3 — POST /identite/recuperation', () => {
  it('RR-2 — adresse inconnue : 202, même forme ; refusée à l’échéance', async () => {
    const r = await demander({ ...bonne(unEmailNeuf('inconnue')) });
    expect(r.statusCode).toBe(202);
    const { numero, answerAt } = recovery.RecoveryAcceptedSchema.parse(r.json());
    expect(answerAt - Date.now()).toBeGreaterThan(HEURE - 60_000);
    await echoir(numero);
    expect((await lire(numero)).json()).toMatchObject({ status: 'rejected' });
  });

  it('RR-4 — la décision n’est lisible qu’après l’échéance', async () => {
    const c = await compteAvecHistorique();
    const { numero } = (await demander(bonne(c.email))).json<{ numero: string }>();
    expect((await lire(numero)).json()).toMatchObject({ status: 'pending' });
    await echoir(numero);
    expect((await lire(numero)).json()).toMatchObject({ status: 'accepted' });
  });

  it('RR-6 — le motif d’un refus est le même pour un compte réel et une adresse inconnue', async () => {
    const c = await compteAvecHistorique();
    const a = (
      await demander({ ...bonne(c.email), firstName: 'X', lastOrder: 'zzz', phone: undefined })
    ).json<{ numero: string }>();
    const b = (await demander(bonne(unEmailNeuf('rien')))).json<{ numero: string }>();
    await echoir(a.numero);
    await echoir(b.numero);
    const ra = (await lire(a.numero)).json<{ reason: string }>();
    const rb = (await lire(b.numero)).json<{ reason: string }>();
    expect(ra.reason).toBe(rb.reason);
    expect(ra.reason).not.toMatch(/prénom|téléphone|commande|montant/i);
  });

  it('RR-3 — les points comparés sont gardés, jamais les valeurs du compte', async () => {
    const c = await compteAvecHistorique();
    const { numero } = (await demander(bonne(c.email))).json<{ numero: string }>();
    const d = await base.prisma.passwordRecoveryRequest.findUniqueOrThrow({ where: { numero } });
    expect(d.points).toEqual({
      evalue: true,
      firstName: true,
      phone: true,
      lastOrder: true,
      amount: false,
    });
    expect(JSON.stringify(d.points)).not.toContain('261341234567');
    expect(d.score).toBe(5);
  });

  it('RR-5 — une seule demande évaluée à la fois ; la seconde est refusée', async () => {
    const c = await compteAvecHistorique();
    const premiere = (await demander(bonne(c.email))).json<{ numero: string }>();
    const seconde = (await demander(bonne(c.email))).json<{ numero: string }>();
    await echoir(premiere.numero);
    await echoir(seconde.numero);
    expect((await lire(premiere.numero)).json().status).toBe('accepted');
    expect((await lire(seconde.numero)).json().status).toBe('rejected');
  });

  it('RR-5 — trois refus évalués puis le compte est fermé, même avec les bonnes réponses', async () => {
    const c = await compteAvecHistorique();
    for (let i = 0; i < recovery.RECOVERY_MAX_REJECTIONS; i += 1) {
      await recuperation.demander(base.prisma, {
        oldEmail: c.email,
        newEmail: unEmailNeuf(`faux${i}`),
        firstName: 'Faux',
      });
    }
    const { numero } = await recuperation.demander(base.prisma, bonne(c.email));
    await echoir(numero);
    expect((await lire(numero)).json().status).toBe('rejected');
  });

  it('RR-5 — des demandes NON évaluées ne verrouillent pas le compte', async () => {
    const c = await compteAvecHistorique();
    const ouverte = await recuperation.demander(base.prisma, bonne(c.email));
    for (let i = 0; i < 5; i += 1) await recuperation.demander(base.prisma, bonne(c.email));
    // La propriétaire se reconnecte : la demande ouverte tombe…
    await recuperation.annulerSurConnexion(base.prisma, c.id);
    await echoir(ouverte.numero);
    // … et une nouvelle demande est encore évaluée.
    const neuve = await recuperation.demander(base.prisma, bonne(c.email));
    await echoir(neuve.numero);
    expect((await lire(neuve.numero)).json().status).toBe('accepted');
  });

  it('D5 — six demandes depuis une IP en une heure : la sixième refusée', async () => {
    const adresse = '10.99.0.1';
    const appel = () =>
      app.inject({
        method: 'POST',
        url: recovery.PATHS.recuperation,
        remoteAddress: adresse,
        payload: bonne(unEmailNeuf('ip')),
      });
    for (let i = 0; i < 5; i += 1) expect((await appel()).statusCode).toBe(202);
    const r = await appel();
    expect(r.statusCode).toBe(429);
    expect(r.headers['retry-after']).toBeDefined();
  });

  it('un corps invalide : 400 (même adresse deux fois)', async () => {
    const e = unEmailNeuf('meme');
    expect((await demander({ ...bonne(e), newEmail: e })).statusCode).toBe(400);
  });
});

describe('F0.3 — confirmation (RR-7)', () => {
  const code = (numero: string) =>
    app.inject({ method: 'POST', url: recovery.recoveryPath(numero, '/code') });
  const confirmer = (numero: string, c: string) =>
    app.inject({
      method: 'POST',
      url: recovery.recoveryPath(numero, '/confirmer'),
      payload: { code: c },
    });

  it('pas de code pour une demande en attente ou refusée : 409', async () => {
    const c = await compteAvecHistorique();
    const { numero } = await recuperation.demander(base.prisma, bonne(c.email));
    expect((await code(numero)).statusCode).toBe(409);
    const refusee = await recuperation.demander(base.prisma, bonne(unEmailNeuf('x')));
    await echoir(refusee.numero);
    expect((await code(refusee.numero)).statusCode).toBe(409);
  });

  it('code juste : adresse changée, sessions coupées, session ouverte, gel levé', async () => {
    const c = await compteAvecHistorique();
    const ancienne = await ouvrirUneSession(base.prisma, c.id);
    const demande = bonne(c.email);
    const { numero } = await recuperation.demander(base.prisma, demande);

    // RR-8 — pendant l'instruction, le numéro mobile money est gelé.
    await expect(
      base.appli.query(`UPDATE shop SET mobile_money_msisdn = '+261340000008' WHERE id = $1`, [
        c.shopId,
      ]),
    ).rejects.toMatchObject({ code: '23514' });

    await echoir(numero);
    expect((await code(numero)).statusCode).toBe(202);
    await poserOtp(base.prisma, cleCodeRecuperation(numero), '424242');
    const r = await confirmer(numero, '424242');
    expect(r.statusCode).toBe(200);
    const s = auth.SessionResponseSchema.parse(r.json());
    expect(s.user).toMatchObject({ id: c.id, email: demande.newEmail });

    const u = await base.prisma.user.findUniqueOrThrow({ where: { id: c.id } });
    expect(u.email).toBe(demande.newEmail);
    expect(u.emailVerifiedAt).toBeInstanceOf(Date);
    const vieille = await base.prisma.session.findUniqueOrThrow({
      where: { id: ancienne.sessionId },
    });
    expect(vieille.revokedAt).toBeInstanceOf(Date);
    expect((await lire(numero)).json().status).toBe('confirmed');
    // Confirmée : le numéro se change de nouveau.
    await base.appli.query(`UPDATE shop SET mobile_money_msisdn = '+261340000008' WHERE id = $1`, [
      c.shopId,
    ]);
    // Une seconde confirmation ne rejoue rien.
    expect((await confirmer(numero, '424242')).statusCode).toBe(409);
  });

  it('code faux : l’adresse ne change pas', async () => {
    const c = await compteAvecHistorique();
    const demande = bonne(c.email);
    const { numero } = await recuperation.demander(base.prisma, demande);
    await echoir(numero);
    await poserOtp(base.prisma, cleCodeRecuperation(numero), '111111');
    expect((await confirmer(numero, '222222')).json().code).toBe('OTP_INVALIDE');
    const u = await base.prisma.user.findUniqueOrThrow({ where: { id: c.id } });
    expect(u.email).toBe(c.email);
  });

  it('nouvelle adresse déjà prise par un autre compte : 409, rien ne change', async () => {
    const c = await compteAvecHistorique();
    const prise = unEmailNeuf('prise');
    await base.prisma.user.create({ data: { email: prise } });
    const { numero } = await recuperation.demander(base.prisma, {
      ...bonne(c.email),
      newEmail: prise,
    });
    await echoir(numero);
    await poserOtp(base.prisma, cleCodeRecuperation(numero), '333333');
    const r = await confirmer(numero, '333333');
    expect(r.statusCode).toBe(409);
    expect(r.json().code).toBe('EMAIL_DEJA_UTILISE');
    expect((await lire(numero)).json().status).toBe('accepted');
  });
});

describe('F0.3 — RR-9, la propriétaire se reconnecte', () => {
  it('un code vérifié sur l’ancienne adresse annule la demande — lue « refusée »', async () => {
    const c = await compteAvecHistorique();
    const { numero } = await recuperation.demander(base.prisma, bonne(c.email));
    await poserOtp(base.prisma, c.email, '555555');
    await service.verifierCode(base.prisma, { email: c.email, code: '555555', language: 'fr' });
    await echoir(numero);
    // « annulée » dirait que les réponses étaient justes : on lit un refus.
    expect((await lire(numero)).json()).toMatchObject({ status: 'rejected' });
    // Le gel est levé avec elle.
    await base.appli.query(`UPDATE shop SET mobile_money_msisdn = '+261340000007' WHERE id = $1`, [
      c.shopId,
    ]);
  });

  it('avant l’échéance, l’annulation ne se voit pas (elle dirait que la propriétaire est active)', async () => {
    const c = await compteAvecHistorique();
    const { numero } = await recuperation.demander(base.prisma, bonne(c.email));
    await recuperation.annulerSurConnexion(base.prisma, c.id);
    expect((await lire(numero)).json().status).toBe('pending');
  });
});

describe('F0.3 — revue : verrou, expiration, codes séparés, concurrence', () => {
  it('trois annulations verrouillent comme trois refus', async () => {
    const c = await compteAvecHistorique();
    for (let i = 0; i < recovery.RECOVERY_MAX_REJECTIONS; i += 1) {
      await recuperation.demander(base.prisma, bonne(c.email));
      await recuperation.annulerSurConnexion(base.prisma, c.id);
    }
    const { numero } = await recuperation.demander(base.prisma, bonne(c.email));
    await echoir(numero);
    expect((await lire(numero)).json().status).toBe('rejected');
  });

  it('RR-10 — une acceptation échue se lit « expirée », libère la place et le gel', async () => {
    const c = await compteAvecHistorique();
    const { numero } = await recuperation.demander(base.prisma, bonne(c.email));
    await base.prisma.passwordRecoveryRequest.update({
      where: { numero },
      data: { reponseLe: new Date(Date.now() - recovery.RECOVERY_ACCEPTANCE_TTL_MS - 1000) },
    });
    expect((await lire(numero)).json().status).toBe('expired');
    expect(
      (await app.inject({ method: 'POST', url: recovery.recoveryPath(numero, '/code') }))
        .statusCode,
    ).toBe(409);
    // Le gel est levé sans que personne n'ait rien écrit.
    await base.appli.query(`UPDATE shop SET mobile_money_msisdn = '+261340000006' WHERE id = $1`, [
      c.shopId,
    ]);
    // Et une nouvelle demande est évaluée.
    const neuve = await recuperation.demander(base.prisma, bonne(c.email));
    await echoir(neuve.numero);
    expect((await lire(neuve.numero)).json().status).toBe('accepted');
  });

  it('le code de récupération n’ouvre pas /otp/verifier, et un code d’inscription ne confirme pas', async () => {
    const c = await compteAvecHistorique();
    const demande = bonne(c.email);
    const { numero } = await recuperation.demander(base.prisma, demande);
    await echoir(numero);
    await poserOtp(base.prisma, cleCodeRecuperation(numero), '616161');
    await expect(
      service.verifierCode(base.prisma, {
        email: demande.newEmail,
        code: '616161',
        language: 'fr',
      }),
    ).rejects.toMatchObject({ code: 'OTP_EXPIRE' });
    await poserOtp(base.prisma, demande.newEmail, '717171');
    const r = await app.inject({
      method: 'POST',
      url: recovery.recoveryPath(numero, '/confirmer'),
      payload: { code: '717171' },
    });
    expect(r.json().code).toBe('OTP_INVALIDE');
  });

  it('deux demandes simultanées sur un compte : une seule acceptée', async () => {
    const c = await compteAvecHistorique();
    const [a, b] = await Promise.all([
      recuperation.demander(base.prisma, bonne(c.email)),
      recuperation.demander(base.prisma, bonne(c.email)),
    ]);
    await echoir(a.numero);
    await echoir(b.numero);
    const etats = [(await lire(a.numero)).json().status, (await lire(b.numero)).json().status];
    expect(etats.sort()).toEqual(['accepted', 'rejected']);
  });

  it('l’anonymisation d’un compte passe malgré une demande ouverte, et l’emporte', async () => {
    const c = await compteAvecHistorique();
    await recuperation.demander(base.prisma, bonne(c.email));
    await base.prisma.$transaction((tx) => depotCompte.anonymiser(tx, c.id, c.email, new Date()));
    expect(await base.prisma.passwordRecoveryRequest.count({ where: { userTargetId: c.id } })).toBe(
      0,
    );
  });
});

describe('F0.3 — un numéro inconnu', () => {
  it('404 pour un numéro bien formé qui n’existe pas ; 400 mal formé', async () => {
    expect((await lire('REC-AAAAAAAA')).statusCode).toBe(404);
    expect((await lire('abc')).statusCode).toBe(400);
  });

  it('le code envoyé est rangé haché, sous la clé du dossier', async () => {
    const c = await compteAvecHistorique();
    const { numero } = await recuperation.demander(base.prisma, bonne(c.email));
    await echoir(numero);
    const vus: string[] = [];
    const avant = console.warn;
    const ancien = process.env['OTP_EN_CLAIR'];
    process.env['OTP_EN_CLAIR'] = '1';
    console.warn = (...a: unknown[]) => void vus.push(a.map(String).join(' '));
    try {
      await recuperation.envoyerCode(base.prisma, numero);
    } finally {
      console.warn = avant;
      if (ancien === undefined) delete process.env['OTP_EN_CLAIR'];
      else process.env['OTP_EN_CLAIR'] = ancien;
    }
    const code = /(\d{6})\s*$/.exec(vus.join('\n'))?.[1];
    expect(code).toBeDefined();
    const otp = await base.prisma.otpCode.findFirstOrThrow({
      where: { email: cleCodeRecuperation(numero) },
    });
    expect(otp.codeHash).toBe(createHash('sha256').update(code!).digest('hex'));
  });
});
