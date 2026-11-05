/**
 * Lot R — les retraits demandés par la boutique : la demande (six règles), le
 * versement, le refus, le rapprochement.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { payment } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { enregistrerRoutesPaiement } from '../src/modules/paiement/routes.js';
import { service as paiement } from '../src/modules/paiement/index.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutesPaiement(f, db, null, new Limiteur()),
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const NUMERO = '+261340000123';

/** Une boutique, et ce que JP lui doit sur des commandes au statut donné. */
async function boutique(
  ventes: readonly { montant: number; statut?: 'confirmed' | 'paid' }[],
  o: { verifiee?: boolean; numero?: string | null } = {},
) {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('retrait') } });
  const shop = await base.prisma.shop.create({
    data: {
      userId: u.id,
      name: 'Tiana',
      slug: `tiana-${crypto.randomUUID()}`,
      verificationStatus: o.verifiee === false ? 'unverified' : 'verified',
      mobileMoneyMsisdn: o.numero === undefined ? NUMERO : o.numero,
    },
  });
  const acheteuse = await base.prisma.user.create({ data: { email: unEmailNeuf('ach') } });
  for (const v of ventes) {
    const commande = await base.prisma.salesOrder.create({
      data: {
        numero: `R-${crypto.randomUUID()}`,
        buyerId: acheteuse.id,
        universeKey: 'mode',
        subtotal: v.montant,
        total: v.montant,
        status: v.statut ?? 'confirmed',
      },
    });
    const p = await base.prisma.payment.create({
      data: {
        orderId: commande.id,
        beneficiaryType: 'shop',
        destinationMsisdn: NUMERO,
        amount: v.montant,
        status: 'confirmed',
        method: 'mvola',
        externalReference: crypto.randomUUID(),
        idempotencyKey: crypto.randomUUID(),
      },
    });
    await base.prisma.ledgerEntry.create({
      data: {
        paymentId: p.id,
        type: 'encaissement',
        amount: v.montant,
        direction: 'credit',
        account: 'shop',
        holderId: shop.id,
      },
    });
  }
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { shop, userId: u.id, entetes: enTeteBearer(s.jetonAcces) };
}

const demander = (entetes: Record<string, string>, montant: number, cle = crypto.randomUUID()) =>
  app.inject({
    method: 'POST',
    url: payment.PATHS.retraits,
    headers: { ...entetes, 'idempotency-key': cle },
    payload: { amountAriary: montant },
  });

const lister = async (entetes: Record<string, string>) =>
  payment.WithdrawalListSchema.parse(
    (await app.inject({ method: 'GET', url: payment.PATHS.retraits, headers: entetes })).json(),
  );

const disponible = async (shopId: string) =>
  (await paiement.argent.soldes(base.prisma, shopId))[0]?.disponible ?? 0;

describe('Lot R — demander un retrait', () => {
  it('les règles : 5 000 Ar minimum, 48 h, le numéro masqué', async () => {
    const b = await boutique([{ montant: 30_000 }]);
    expect((await lister(b.entetes)).rules).toEqual({
      minimumAriary: 5000,
      delayHours: 48,
      allowed: true,
      destination: '034 •• ••• 23',
    });
  });

  it('la demande bloque son montant : le disponible baisse, la liste montre le retrait en cours', async () => {
    const b = await boutique([{ montant: 30_000 }]);
    const r = await demander(b.entetes, 20_000);
    expect(r.statusCode).toBe(201);
    expect(payment.WithdrawalSchema.parse(r.json())).toMatchObject({
      amountAriary: 20_000,
      status: 'requested',
      destination: '034 •• ••• 23',
      reference: null,
    });
    expect(await disponible(b.shop.id)).toBe(10_000);
    const l = await lister(b.entetes);
    expect(l.pending?.amountAriary).toBe(20_000);
    expect(l.items).toHaveLength(1);
  });

  it('refusée : sous le minimum, au-delà du disponible, un second retrait en cours', async () => {
    const b = await boutique([{ montant: 30_000 }, { montant: 50_000, statut: 'paid' }]);
    const sous = await demander(b.entetes, 4_999);
    expect(sous.statusCode).toBe(409);
    expect(sous.json().code).toBe('RETRAIT_SOUS_MINIMUM');
    // L'argent d'une commande pas encore reçue n'est pas disponible.
    const trop = await demander(b.entetes, 30_001);
    expect(trop.json().code).toBe('RETRAIT_AU_DELA_DU_DISPONIBLE');
    expect((await demander(b.entetes, 10_000)).statusCode).toBe(201);
    const second = await demander(b.entetes, 5_000);
    expect(second.json().code).toBe('RETRAIT_EN_COURS');
  });

  it('refusée sans vérification ou sans numéro : rien à qui verser (DP-16)', async () => {
    const a = await boutique([{ montant: 30_000 }], { verifiee: false });
    expect((await demander(a.entetes, 10_000)).json().code).toBe('RETRAIT_IMPOSSIBLE');
    expect((await lister(a.entetes)).rules.allowed).toBe(false);
    const b = await boutique([{ montant: 30_000 }], { numero: null });
    expect((await demander(b.entetes, 10_000)).json().code).toBe('RETRAIT_IMPOSSIBLE');
    expect((await lister(b.entetes)).rules.destination).toBeNull();
  });

  it('deux appuis avec la même clé : un seul retrait ; sans clé : 400', async () => {
    const b = await boutique([{ montant: 30_000 }]);
    const cle = crypto.randomUUID();
    const r1 = await demander(b.entetes, 10_000, cle);
    const r2 = await demander(b.entetes, 10_000, cle);
    expect(r2.json().id).toBe(r1.json().id);
    expect(await base.prisma.withdrawal.count({ where: { shopId: b.shop.id } })).toBe(1);
    const sansCle = await app.inject({
      method: 'POST',
      url: payment.PATHS.retraits,
      headers: b.entetes,
      payload: { amountAriary: 10_000 },
    });
    expect(sansCle.statusCode).toBe(400);
  });

  it('sans boutique : 403 ; la base refuse un second retrait en cours', async () => {
    const u = await base.prisma.user.create({ data: { email: unEmailNeuf('sans') } });
    const s = await ouvrirUneSession(base.prisma, u.id);
    expect((await demander(enTeteBearer(s.jetonAcces), 10_000)).statusCode).toBe(403);

    const b = await boutique([{ montant: 30_000 }]);
    await demander(b.entetes, 10_000);
    await expect(
      base.prisma.withdrawal.create({
        data: { shopId: b.shop.id, requestedById: b.userId, amount: 5_000, msisdn: NUMERO },
      }),
    ).rejects.toThrow();
  });
});

describe('Lot R — l’équipe vire, ou refuse', () => {
  it('payer : écriture `reversement`, le disponible ne bouge pas, la boutique est prévenue ; rejoué : rien de plus', async () => {
    const b = await boutique([{ montant: 30_000 }]);
    const w = (await demander(b.entetes, 20_000)).json();
    expect(await paiement.retraits.aFaire(base.prisma)).toContainEqual(
      expect.objectContaining({ id: w.id, msisdn: NUMERO, montant: 20_000 }),
    );

    expect(await paiement.retraits.payer(base.prisma, w.id, 'MP2611.0001')).toEqual({
      deja: false,
    });
    expect(await disponible(b.shop.id)).toBe(10_000);
    const versement = await base.prisma.ledgerEntry.findFirstOrThrow({
      where: { holderId: b.shop.id, type: 'reversement' },
    });
    expect(versement).toMatchObject({
      amount: 20_000,
      direction: 'debit',
      reference: 'MP2611.0001',
    });
    expect(
      await base.prisma.notification.count({
        where: { recipientId: b.userId, type: 'argent.verse' },
      }),
    ).toBe(1);
    const l = await lister(b.entetes);
    expect(l.pending).toBeNull();
    expect(l.items[0]).toMatchObject({ status: 'paid', reference: 'MP2611.0001' });

    expect(await paiement.retraits.payer(base.prisma, w.id, 'MP2611.0001')).toEqual({ deja: true });
    await expect(paiement.retraits.payer(base.prisma, w.id, 'AUTRE')).rejects.toBeInstanceOf(
      paiement.argent.RefusArgent,
    );
    // Un nouveau retrait est de nouveau possible.
    expect((await demander(b.entetes, 10_000)).statusCode).toBe(201);
  });

  it('refuser : le montant redevient disponible, la boutique lit le motif', async () => {
    const b = await boutique([{ montant: 30_000 }]);
    const w = (await demander(b.entetes, 25_000)).json();
    await expect(paiement.retraits.refuser(base.prisma, w.id, '  ')).rejects.toBeInstanceOf(
      paiement.argent.RefusArgent,
    );
    await paiement.retraits.refuser(base.prisma, w.id, 'Numéro injoignable');
    expect(await disponible(b.shop.id)).toBe(30_000);
    expect((await lister(b.entetes)).items[0]).toMatchObject({
      status: 'refused',
      refusedReason: 'Numéro injoignable',
    });
    const n = await base.prisma.notification.findFirstOrThrow({
      where: { recipientId: b.userId, type: 'argent.retrait_refuse' },
    });
    expect(n.body).toContain('Numéro injoignable');
    await expect(paiement.retraits.payer(base.prisma, w.id, 'X-1')).rejects.toBeInstanceOf(
      paiement.argent.RefusArgent,
    );
  });

  it('payer est refusé si le disponible a baissé depuis la demande (signalement ouvert)', async () => {
    const b = await boutique([{ montant: 30_000 }]);
    const w = (await demander(b.entetes, 30_000)).json();
    // Un versement manuel passé entre-temps (hors application) consomme l'argent.
    await base.prisma.ledgerEntry.create({
      data: {
        type: 'reversement',
        reference: 'MANUEL-1',
        amount: 10_000,
        direction: 'debit',
        account: 'shop',
        holderId: b.shop.id,
      },
    });
    await expect(paiement.retraits.payer(base.prisma, w.id, 'MP-2')).rejects.toBeInstanceOf(
      paiement.argent.RefusArgent,
    );
    // Rien n'est écrit : le retrait reste en cours.
    expect((await lister(b.entetes)).pending?.id).toBe(w.id);
  });

  it('le rapprochement compte le dû, le bloqué et le versé', async () => {
    const avant = await paiement.retraits.rapprochement(base.prisma);
    const b = await boutique([{ montant: 40_000 }, { montant: 10_000, statut: 'paid' }]);
    const w = (await demander(b.entetes, 15_000)).json();
    const pendant = await paiement.retraits.rapprochement(base.prisma);
    expect(pendant.duBoutiques - avant.duBoutiques).toBe(50_000);
    expect(pendant.enRetrait - avant.enRetrait).toBe(15_000);
    await paiement.retraits.payer(base.prisma, w.id, 'MP-RAP');
    const apres = await paiement.retraits.rapprochement(base.prisma);
    expect(apres.duBoutiques - avant.duBoutiques).toBe(35_000);
    expect(apres.dejaVerse - avant.dejaVerse).toBe(15_000);
  });
});
