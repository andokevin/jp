/** F0.14 — débit OTP, fenêtre glissante, anti-énumération. Spec : docs/specs/F0.14-debit-otp.md */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { auth } from '@jp/contracts';
import { Limiteur, MagasinMemoire, type MagasinDebit } from '../src/plateforme/debit.js';
import { MagasinDebitRedis } from '../src/plateforme/debit-redis.js';
import { creerServeur } from '../src/plateforme/serveur.js';
import { enregistrerRoutes } from '../src/modules/identite/routes.js';
import { service } from '../src/modules/identite/service.js';
import {
  delaiLisible,
  empreinteAdresse,
  oublierParametresOtp,
  PARAMETRES_OTP_DEFAUT,
  reglesOtp,
  reseauIp,
} from '../src/modules/identite/parametres-otp.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { demarrerRedis, type RedisDeTest } from './redis.js';
import { creerUtilisateur, poserOtp, unEmailNeuf } from './fixtures.js';

const MIN = 60_000;
const T0 = 1_800_000_000_000;
const une = (cle: string, max: number, fenetreMs: number) => ({
  nom: cle,
  cle,
  regle: { max, fenetreMs },
});

let base: BaseDeTest;
let redis: RedisDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  [base, redis] = await Promise.all([demarrerBase(), demarrerRedis()]);
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutes(f, db),
  });
  await app.ready();
}, 300_000);

afterAll(async () => {
  await app?.close();
  await redis?.arreter();
  await base?.arreter();
});

beforeEach(() => oublierParametresOtp());

// ─────────────────────────────────────────────────────────────────────────────
// Le limiteur, sur les deux magasins : même algorithme, même verdict.
// ─────────────────────────────────────────────────────────────────────────────

const magasins: [string, () => MagasinDebit][] = [
  ['mémoire', () => new MagasinMemoire()],
  ['Redis', () => new MagasinDebitRedis(redis.client(), `t:${crypto.randomUUID()}:`)],
];

describe.each(magasins)('F0.14 — le limiteur (%s)', (_nom, fabrique) => {
  it('2 demandes en 30 s sur « 1 par minute » : la seconde refusée, attente de 30 s', async () => {
    const l = new Limiteur(fabrique());
    const r = [une('m', 1, MIN)];
    expect((await l.consommer(r, T0)).autorise).toBe(true);
    const refus = await l.consommer(r, T0 + 30_000);
    expect(refus).toEqual({ autorise: false, attendreS: 30, refusePar: 'm' });
  });

  it('6 demandes en 1 h sur « 5 par heure » : refus ; la fenêtre GLISSE', async () => {
    const l = new Limiteur(fabrique());
    const r = [une('h', 5, 60 * MIN)];
    for (let i = 0; i < 5; i += 1) {
      expect((await l.consommer(r, T0 + i * 10 * MIN)).autorise).toBe(true);
    }
    // 6ᵉ à T0+50 min : la plus ancienne (T0) sort à T0+60 min → 10 min.
    expect(await l.consommer(r, T0 + 50 * MIN)).toMatchObject({ autorise: false, attendreS: 600 });
    // À T0+60 min pile, T0 est sortie : une place.
    expect((await l.consommer(r, T0 + 60 * MIN)).autorise).toBe(true);
    // Mais pas deux : T0+10 min est encore dedans.
    expect((await l.consommer(r, T0 + 60 * MIN + 1)).autorise).toBe(false);
  });

  it('RD-2 — une demande refusée ne consomme aucun quota', async () => {
    const l = new Limiteur(fabrique());
    const r = [une('large', 10, 60 * MIN), une('etroit', 1, MIN)];
    expect((await l.consommer(r, T0)).autorise).toBe(true);
    for (let i = 1; i <= 20; i += 1) {
      expect((await l.consommer(r, T0 + i * 1000)).refusePar).toBe('etroit');
    }
    // Vingt refus plus tard, « large » n'en compte qu'une : il en reste neuf.
    for (let i = 0; i < 9; i += 1) {
      expect((await l.consommer(r, T0 + (i + 2) * MIN)).autorise).toBe(true);
    }
    expect((await l.consommer(r, T0 + 12 * MIN)).refusePar).toBe('large');
  });

  it('RD-2 — le refus rendu est le premier dans l’ordre donné', async () => {
    const l = new Limiteur(fabrique());
    const r = [une('ip', 1, MIN), une('minute', 1, MIN)];
    await l.consommer(r, T0);
    expect((await l.consommer(r, T0 + 1)).refusePar).toBe('ip');
  });

  it('deux demandes au même instant sont deux demandes', async () => {
    const l = new Limiteur(fabrique());
    const r = [une('x', 2, MIN)];
    await l.consommer(r, T0);
    await l.consommer(r, T0);
    expect((await l.consommer(r, T0)).autorise).toBe(false);
  });
});

describe('F0.14 — Redis partagé (D2)', () => {
  it('deux limiteurs sur le même Redis voient le même compte', async () => {
    const prefixe = `t:${crypto.randomUUID()}:`;
    const a = new Limiteur(new MagasinDebitRedis(redis.client(), prefixe));
    const b = new Limiteur(new MagasinDebitRedis(redis.client(), prefixe));
    const r = [une('partage', 1, MIN)];
    expect((await a.consommer(r, T0)).autorise).toBe(true);
    expect((await b.consommer(r, T0 + 1000)).autorise).toBe(false);
  });

  it('cinquante demandes simultanées sur « 5 » : exactement cinq passent', async () => {
    const prefixe = `t:${crypto.randomUUID()}:`;
    const r = [une('course', 5, MIN)];
    const verdicts = await Promise.all(
      Array.from({ length: 50 }, () =>
        new Limiteur(new MagasinDebitRedis(redis.client(), prefixe)).consommer(r, T0),
      ),
    );
    expect(verdicts.filter((v) => v.autorise)).toHaveLength(5);
  });
});

describe('F0.14 — pannes et cas limites', () => {
  it('D2 — Redis injoignable OUVRE le débit, et le signale', async () => {
    const mort = redis.client();
    await mort.quit();
    const pannes: unknown[] = [];
    const l = new Limiteur(new MagasinDebitRedis(mort, 't:', (e) => pannes.push(e)));
    expect((await l.consommer([une('p', 1, MIN)], T0)).autorise).toBe(true);
    expect((await l.verifier('p', { max: 1, fenetreMs: MIN })).autorise).toBe(true);
    expect(pannes).toHaveLength(2);
  });

  it('un plafond abaissé sous le compte déjà enregistré attend la bonne sortie', async () => {
    const l = new Limiteur(new MagasinMemoire());
    for (let i = 0; i < 5; i += 1) await l.consommer([une('b', 5, 60 * MIN)], T0 + i * MIN);
    // Plafond passé de 5 à 2 : il faut voir sortir 4 instants (0..3 min).
    expect((await l.consommer([une('b', 2, 60 * MIN)], T0 + 10 * MIN)).attendreS).toBe(53 * 60);
  });

  it('un plafond nul est traité comme 1, jamais comme NaN', async () => {
    const l = new Limiteur(new MagasinMemoire());
    expect((await l.consommer([une('z', 0, MIN)], T0)).autorise).toBe(true);
    expect((await l.consommer([une('z', 0, MIN)], T0 + 1)).attendreS).toBe(60);
  });
});

describe('F0.14 — règles et délais', () => {
  it('RD-2 — IP, jour, heure, minute, dans cet ordre ; RD-5 — pas d’adresse dans les clés', () => {
    const r = reglesOtp(PARAMETRES_OTP_DEFAUT, 'Hanta@JP.mg ', '10.0.0.1');
    expect(r.map((x) => x.nom)).toEqual(['ip', 'jour', 'heure', 'minute']);
    for (const x of r) expect(x.cle.toLowerCase()).not.toContain('hanta');
    expect(r[1]!.cle).toContain(empreinteAdresse('hanta@jp.mg'));
  });

  it.each([
    ['10.0.0.1', '10.0.0.1'],
    ['::ffff:10.0.0.1', '10.0.0.1'],
    ['2001:db8:85a3:0:1:2:3:4', '2001:db8:85a3:0::/64'],
    ['2001:db8:85a3::1', '2001:db8:85a3:0::/64'],
  ])('l’IP %s compte comme %s (IPv6 par /64)', (ip, reseau) => {
    expect(reseauIp(ip)).toBe(reseau);
  });

  it.each([
    [1, '1 s'],
    [24, '24 s'],
    [60, '1 min'],
    [61, '2 min'],
    [240, '4 min'],
    [3600, '1 h'],
    [5400, '1 h 30'],
  ])('RD-3 — %i s se lit « %s » (arrondi au-dessus)', (s, lu) => {
    expect(delaiLisible(s)).toBe(lu);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// La route
// ─────────────────────────────────────────────────────────────────────────────

let ip = 0;
const adresse = () => `10.20.${Math.floor(++ip / 250)}.${ip % 250}`;
const emettre = (email: string, remoteAddress = adresse(), langue = 'fr') =>
  app.inject({
    method: 'POST',
    url: '/identite/otp/emettre',
    remoteAddress,
    headers: { 'Idempotency-Key': crypto.randomUUID(), 'accept-language': langue },
    payload: { email, purpose: 'signup' },
  });

describe('F0.14 — POST /identite/otp/emettre', () => {
  it('RD-3 — le 2ᵉ code dans la minute : 429, Retry-After, délai lisible', async () => {
    const email = unEmailNeuf('debit');
    expect((await emettre(email)).statusCode).toBe(202);
    const r = await emettre(email);
    expect(r.statusCode).toBe(429);
    const attente = Number(r.headers['retry-after']);
    expect(attente).toBeGreaterThan(0);
    expect(attente).toBeLessThanOrEqual(60);
    expect(r.json()).toMatchObject({
      code: 'OTP_DEBIT_DEPASSE',
      message: expect.stringMatching(/^Trop de demandes\. Réessayez dans \d+ (s|min)\.$/),
    });
  });

  it('CORS laisse lire Retry-After au navigateur', async () => {
    const serveur = await creerServeur({
      db: base.prisma,
      journaux: false,
      origines: ['https://jp.mg'],
      modules: (f, db) => enregistrerRoutes(f, db),
    });
    const email = unEmailNeuf('cors');
    const appel = () =>
      serveur.inject({
        method: 'POST',
        url: '/identite/otp/emettre',
        remoteAddress: adresse(),
        headers: { 'Idempotency-Key': crypto.randomUUID(), origin: 'https://jp.mg' },
        payload: { email, purpose: 'signup' },
      });
    await appel();
    const r = await appel();
    await serveur.close();
    expect(r.statusCode).toBe(429);
    expect(String(r.headers['access-control-expose-headers']).toLowerCase()).toContain(
      'retry-after',
    );
  });

  it('le même refus en malagasy', async () => {
    const email = unEmailNeuf('debit-mg');
    await emettre(email, adresse(), 'mg');
    const r = await emettre(email, adresse(), 'mg');
    expect(r.json().message).toMatch(/^Be loatra ny fangatahana\. Andramo afaka \d+ (s|min)\.$/);
  });

  it('51 demandes depuis une IP en 10 min : la 51ᵉ refusée par l’IP', async () => {
    const ipUnique = adresse();
    for (let i = 0; i < auth.OTP_RATE_LIMITS.perIp10Min; i += 1) {
      expect((await emettre(unEmailNeuf(`ip${i}`), ipUnique)).statusCode).toBe(202);
    }
    expect((await emettre(unEmailNeuf('ip-trop'), ipUnique)).statusCode).toBe(429);
  });

  it('un corps invalide n’use aucun quota', async () => {
    const ipUnique = adresse();
    for (let i = 0; i < 60; i += 1) {
      const r = await app.inject({
        method: 'POST',
        url: '/identite/otp/emettre',
        remoteAddress: ipUnique,
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        payload: { email: 'pas-une-adresse' },
      });
      expect(r.statusCode).toBe(400);
    }
    expect((await emettre(unEmailNeuf('apres'), ipUnique)).statusCode).toBe(202);
  });

  it('D4 — les plafonds suivent setting', async () => {
    await base.proprietaire.query(
      `UPDATE setting SET value = '2' WHERE key = 'otp_max_par_minute'`,
    );
    oublierParametresOtp();
    try {
      const email = unEmailNeuf('reglage');
      expect((await emettre(email)).statusCode).toBe(202);
      expect((await emettre(email)).statusCode).toBe(202);
      expect((await emettre(email)).statusCode).toBe(429);
    } finally {
      await base.proprietaire.query(
        `UPDATE setting SET value = '1' WHERE key = 'otp_max_par_minute'`,
      );
    }
  });

  it('RD-5 — aucune adresse en clair dans ce qui est journalisé', async () => {
    const email = unEmailNeuf('journal');
    const sorties: string[] = [];
    const avant = { warn: console.warn, error: console.error, log: console.log };
    const capter = (...a: unknown[]) => sorties.push(a.map(String).join(' '));
    console.warn = capter;
    console.error = capter;
    console.log = capter;
    try {
      await emettre(email);
      await emettre(email); // le refus émet aussi un événement
    } finally {
      Object.assign(console, avant);
    }
    expect(sorties.length).toBeGreaterThan(0);
    for (const s of sorties) expect(s).not.toContain(email);
  });
});

describe('F0.14 — vérification (R-C7)', () => {
  it('5 codes faux invalident le code ; un nouveau code fonctionne', async () => {
    const email = unEmailNeuf('essais');
    await poserOtp(base.prisma, email, '111111');
    for (let i = 0; i < auth.OTP_MAX_ATTEMPTS; i += 1) {
      await expect(
        service.verifierCode(base.prisma, { email, code: '000000', language: 'fr' }),
      ).rejects.toMatchObject({ code: 'OTP_INVALIDE' });
    }
    await expect(
      service.verifierCode(base.prisma, { email, code: '111111', language: 'fr' }),
    ).rejects.toMatchObject({ code: 'OTP_TENTATIVES_DEPASSEES' });
    await poserOtp(base.prisma, email, '222222');
    const s = await service.verifierCode(base.prisma, { email, code: '222222', language: 'fr' });
    expect(s.token).toEqual(expect.any(String));
  });
});

describe('F0.14 — RD-4, anti-énumération par le temps', () => {
  it('la demande sans objet écrit une ligne née consommée, qui n’ouvre rien', async () => {
    const email = unEmailNeuf('inconnue');
    await service.demanderCode(base.prisma, { email, purpose: 'login' });
    const lignes = await base.prisma.otpCode.findMany({ where: { email } });
    expect(lignes).toHaveLength(1);
    expect(lignes[0]!.consumedAt).toBeInstanceOf(Date);
  });

  it('la demande sans objet n’éclipse pas le vrai code de la personne', async () => {
    const email = unEmailNeuf('eclipse');
    await creerUtilisateur(base.prisma, email);
    await poserOtp(base.prisma, email, '333333');
    // Quelqu'un tente « inscription » sur cette adresse déjà prise.
    await service.demanderCode(base.prisma, { email, purpose: 'signup' });
    const s = await service.verifierCode(base.prisma, { email, code: '333333', language: 'fr' });
    expect(s.user.email).toBe(email);
  });

  it('écart de temps adresse connue / inconnue sous le seuil, sur 100 appels', async () => {
    const connues: string[] = [];
    for (let i = 0; i < 100; i += 1) {
      const e = unEmailNeuf(`connue${i}`);
      await creerUtilisateur(base.prisma, e);
      connues.push(e);
    }
    const duree = async (email: string) => {
      const t = performance.now();
      await service.demanderCode(base.prisma, { email, purpose: 'login' });
      return performance.now() - t;
    };
    // Échauffement, puis appels ALTERNÉS : une dérive de la machine pèse
    // pareil sur les deux séries.
    await duree(unEmailNeuf('chauffe'));
    const a: number[] = [];
    const b: number[] = [];
    for (let i = 0; i < 100; i += 1) {
      a.push(await duree(connues[i]!));
      b.push(await duree(unEmailNeuf(`inconnue${i}`)));
    }
    const mediane = (x: number[]) => [...x].sort((p, q) => p - q)[Math.floor(x.length / 2)]!;
    const ecart = Math.abs(mediane(a) - mediane(b));
    // Avant F0.14, la demande sans objet s'épargnait une écriture : l'écart
    // valait le temps d'un INSERT. Le seuil est bien en dessous.
    expect(ecart).toBeLessThan(Math.max(1, mediane(a) * 0.25));
  }, 60_000);
});
