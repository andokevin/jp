/** F0.16 — téléphone en contact de livraison. Spec : docs/specs/F0.16-telephone.md */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { phone as contrat } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { enregistrerRoutes } from '../src/modules/identite/routes.js';
import { telephone, telephoneVerifie } from '../src/modules/identite/telephone.js';
import { depotCompte } from '../src/modules/identite/repository.js';
import type { EnvoiSms, FournisseurSms } from '../src/modules/notification/sms.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;
const envoyes: EnvoiSms[] = [];
let enPanne = false;

/** Un fournisseur qui garde les SMS : le code se lit dans le texte, comme sur le téléphone. */
const faux: FournisseurSms = {
  nom: 'faux',
  reel: true,
  envoyer: async (e) => {
    if (enPanne) throw new Error('opérateur injoignable');
    envoyes.push(e);
    return { reference: `ref-${envoyes.length}`, coutAriary: 40 };
  },
};

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutes(f, db, undefined, new Limiteur(), faux),
  });
  await app.ready();
});

beforeEach(() => {
  enPanne = false;
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

async function connectee() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('tel') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { u, entetes: enTeteBearer(s.jetonAcces) };
}

const donner = (entetes: Record<string, string>, phone: string) =>
  app.inject({
    method: 'POST',
    url: contrat.PATHS.telephone,
    headers: entetes,
    payload: { phone },
  });
const verifier = (entetes: Record<string, string>, code: string) =>
  app.inject({ method: 'POST', url: contrat.PATHS.verifier, headers: entetes, payload: { code } });
const dernierCode = () => /(\d{6})/.exec(envoyes.at(-1)!.texte)![1]!;

describe('F0.16 — donner et vérifier son numéro (RT-2)', () => {
  it('le numéro saisi est normalisé, un SMS part vers +261…, le bon code vérifie', async () => {
    const c = await connectee();
    const r = await donner(c.entetes, '034 12 345 67');
    expect(r.statusCode).toBe(202);
    expect(contrat.PhoneSentSchema.parse(r.json())).toMatchObject({
      phone: '0341234567',
      verified: false,
      skipAfterS: 60,
    });
    expect(envoyes.at(-1)!.msisdn).toBe('+261341234567');
    const ligne = await base.prisma.notificationSms.findFirstOrThrow({
      where: { msisdn: '+261341234567', reference: `ref-${envoyes.length}` },
    });
    expect(ligne).toMatchObject({ status: 'sent', costAriary: 40, operator: 'faux' });

    const v = await verifier(c.entetes, dernierCode());
    expect(v.statusCode).toBe(200);
    expect(v.json()).toEqual({ phone: '0341234567', verified: true });
    const u = await base.prisma.user.findUniqueOrThrow({ where: { id: c.u.id } });
    expect(u.phoneVerifiedAt).toBeInstanceOf(Date);
  });

  it('un mauvais code : refusé, rien n’est vérifié', async () => {
    const c = await connectee();
    await donner(c.entetes, '0331234567');
    const faux6 = dernierCode() === '000000' ? '111111' : '000000';
    expect((await verifier(c.entetes, faux6)).json().code).toBe('OTP_INVALIDE');
    expect((await telephone.lire(base.prisma, c.u.id)).verified).toBe(false);
  });

  it('RT-2 — le code d’un autre numéro ne vérifie pas celui-ci', async () => {
    const c = await connectee();
    await donner(c.entetes, '0321111111');
    const codePremier = dernierCode();
    await telephone.enregistrer(base.prisma, faux, c.u.id, '0322222222');
    const r = await verifier(c.entetes, codePremier);
    expect(r.statusCode).toBeGreaterThanOrEqual(400);
    expect(await telephone.lire(base.prisma, c.u.id)).toEqual({
      phone: '0322222222',
      verified: false,
    });
  });

  it('sans numéro : TELEPHONE_ABSENT', async () => {
    const c = await connectee();
    expect((await verifier(c.entetes, '123456')).json().code).toBe('TELEPHONE_ABSENT');
  });
});

describe('F0.16 — les règles', () => {
  it('RT-1 — un compte naît sans numéro', async () => {
    const c = await connectee();
    const r = await app.inject({ method: 'GET', url: contrat.PATHS.telephone, headers: c.entetes });
    expect(r.json()).toEqual({ phone: null, verified: false });
  });

  it('RT-6 — le même numéro déjà vérifié : aucun SMS, 200', async () => {
    const c = await connectee();
    await donner(c.entetes, '0341230000');
    await verifier(c.entetes, dernierCode());
    const avant = envoyes.length;
    const r = await donner(c.entetes, '+261 34 12 300 00');
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ verified: true, expiresInS: null });
    expect(envoyes.length).toBe(avant);
  });

  it('RT-5 — un autre numéro, par cette route ou par le profil, efface la vérification', async () => {
    const c = await connectee();
    await donner(c.entetes, '0341230001');
    await verifier(c.entetes, dernierCode());

    // Le même numéro redonné par le profil garde la vérification.
    await app.inject({
      method: 'PATCH',
      url: '/identite/profil',
      headers: { ...c.entetes, 'idempotency-key': crypto.randomUUID() },
      payload: { phone: '0341230001' },
    });
    expect((await telephone.lire(base.prisma, c.u.id)).verified).toBe(true);

    await app.inject({
      method: 'PATCH',
      url: '/identite/profil',
      headers: { ...c.entetes, 'idempotency-key': crypto.randomUUID() },
      payload: { phone: '0341230002' },
    });
    expect(await telephone.lire(base.prisma, c.u.id)).toEqual({
      phone: '0341230002',
      verified: false,
    });
  });

  it('RT-4 — deux comptes, un même numéro : permis', async () => {
    const a = await connectee();
    const b = await connectee();
    expect((await donner(a.entetes, '0371234567')).statusCode).toBe(202);
    expect((await donner(b.entetes, '0371234567')).statusCode).toBe(202);
  });

  it('RT-7 — au 4ᵉ SMS du jour vers un même numéro : aucun SMS, mais le numéro est enregistré', async () => {
    const numero = '0389876543';
    const statuts: number[] = [];
    let dernier: Awaited<ReturnType<typeof connectee>> | null = null;
    const avant = envoyes.length;
    for (let i = 0; i < 4; i += 1) {
      dernier = await connectee();
      statuts.push((await donner(dernier.entetes, numero)).statusCode);
    }
    // Revue (R-C16) : un tiers qui a fait partir trois SMS ne bloque pas
    // l'acheteuse ; son numéro est gardé, non vérifié, sans SMS.
    expect(statuts).toEqual([202, 202, 202, 200]);
    expect(envoyes.length - avant).toBe(3);
    expect(await telephone.lire(base.prisma, dernier!.u.id)).toEqual({
      phone: numero,
      verified: false,
    });
  });

  it('F0.11 (revue) — supprimer un compte au numéro vérifié passe', async () => {
    const c = await connectee();
    await donner(c.entetes, '0341236666');
    await verifier(c.entetes, dernierCode());
    await base.prisma.$transaction((tx) =>
      depotCompte.anonymiser(tx, c.u.id, c.u.email, new Date()),
    );
    const u = await base.prisma.user.findUniqueOrThrow({ where: { id: c.u.id } });
    expect(u).toMatchObject({ phone: null, phoneVerifiedAt: null });
  });

  it('R-C16 — le SMS ne part pas : 503, mais le numéro reste enregistré, non vérifié', async () => {
    const c = await connectee();
    enPanne = true;
    const r = await donner(c.entetes, '0341239999');
    expect(r.statusCode).toBe(503);
    expect(r.json().code).toBe('SMS_INDISPONIBLE');
    expect(await telephone.lire(base.prisma, c.u.id)).toEqual({
      phone: '0341239999',
      verified: false,
    });
    expect(
      await base.prisma.notificationSms.count({
        where: { msisdn: '+261341239999', status: 'failed' },
      }),
    ).toBe(1);
  });

  it('RT-3 — telephoneVerifie : vrai pour le numéro vérifié du compte, quelle que soit l’écriture', async () => {
    const c = await connectee();
    await donner(c.entetes, '0341237777');
    expect(await telephoneVerifie(base.prisma, c.u.id, '0341237777')).toBe(false);
    await verifier(c.entetes, dernierCode());
    expect(await telephoneVerifie(base.prisma, c.u.id, '+261 34 12 377 77')).toBe(true);
    expect(await telephoneVerifie(base.prisma, c.u.id, '0341237778')).toBe(false);
    expect(await telephoneVerifie(base.prisma, c.u.id, 'n’importe quoi')).toBe(false);
  });

  it('un numéro illisible : 400', async () => {
    const c = await connectee();
    expect((await donner(c.entetes, '020 12 345 67')).statusCode).toBe(400);
  });
});
