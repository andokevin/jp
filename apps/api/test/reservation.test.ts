/** F1.10 — réservation temporaire du stock (RB1). Spec : docs/specs/F1.10-reservation.md */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { reservation as contrat } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { ErreurMetier } from '../src/plateforme/erreurs.js';
import { creerSessionInvitee, rattacherInvite } from '../src/plateforme/invite.js';
import { enregistrerRoutesReservation } from '../src/modules/stock/routes.js';
import { reservations, service as stock } from '../src/modules/stock/index.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutesReservation(f, db, new Limiteur()),
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const cle = () => ({ 'idempotency-key': crypto.randomUUID() });

async function uneVariante(stock: number, statut: 'online' | 'hidden' | 'draft' = 'online') {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('vres') } });
  // F1.15 (RA-3) — une boutique qui peut encaisser : sinon rien ne se réserve.
  const s = await base.prisma.shop.create({
    data: {
      userId: u.id,
      name: 'B',
      slug: `res-${crypto.randomUUID()}`,
      verificationStatus: 'verified',
      mobileMoneyMsisdn: '+261340000001',
    },
  });
  const a = await base.prisma.article.create({
    data: {
      shopId: s.id,
      universeKey: 'mode',
      name: 'Robe wax',
      priceAriary: 1000,
      status: statut,
      publishedAt: statut === 'draft' ? null : new Date(),
    },
  });
  const v = await base.prisma.variant.create({ data: { articleId: a.id, stockQuantity: stock } });
  return { shop: s, article: a, variant: v };
}

async function acheteuse() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('ach') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { u, entetes: enTeteBearer(s.jetonAcces), porteur: { userId: u.id } as const };
}

const reserver = (entetes: Record<string, string>, variantId: string, extra = {}) =>
  app.inject({
    method: 'POST',
    url: contrat.PATHS.reservations,
    headers: { ...entetes, ...cle() },
    payload: { variantId, origin: 'catalogue', ...extra },
  });

const variante = (id: string) => base.prisma.variant.findUniqueOrThrow({ where: { id } });

describe('F1.10 — RB1 (RR-1)', () => {
  it('stock 1, 50 demandes parallèles : 1 active, 49 en file ; réservé = 1', async () => {
    const { variant } = await uneVariante(1);
    const gens = await Promise.all(Array.from({ length: 50 }, () => acheteuse()));
    const r = await Promise.all(
      gens.map((g) =>
        reservations.reserver(base.prisma, g.porteur, {
          variantId: variant.id,
          quantity: 1,
          origin: 'catalogue',
        }),
      ),
    );
    expect(r.filter((x) => x.issue === 'creee')).toHaveLength(1);
    expect(r.filter((x) => x.issue === 'enFile')).toHaveLength(49);
    expect((await variante(variant.id)).reservedQuantity).toBe(1);
    const positions = r.filter((x) => x.issue === 'enFile').map((x) => x.reservation.position);
    expect(new Set(positions).size).toBe(49);
  }, 60_000);

  it('inter-canaux : direct et catalogue simultanés sur stock 1 — une seule active', async () => {
    const { variant } = await uneVariante(1);
    const [a, b] = await Promise.all([acheteuse(), acheteuse()]);
    const r = await Promise.all([
      reservations.reserver(base.prisma, a.porteur, {
        variantId: variant.id,
        quantity: 1,
        origin: 'direct',
      }),
      reservations.reserver(base.prisma, b.porteur, {
        variantId: variant.id,
        quantity: 1,
        origin: 'catalogue',
      }),
    ]);
    expect(r.map((x) => x.issue).sort()).toEqual(['creee', 'enFile']);
  });

  it('somme des actives ≤ stock, sur une suite concurrente aléatoire', async () => {
    const { variant } = await uneVariante(5);
    const gens = await Promise.all(Array.from({ length: 12 }, () => acheteuse()));
    const ops = gens.flatMap((g, i) => [
      reservations
        .reserver(base.prisma, g.porteur, {
          variantId: variant.id,
          quantity: 1 + (i % 3),
          origin: 'catalogue',
        })
        .then(async (r) => {
          if (i % 2 === 0) await reservations.annuler(base.prisma, g.porteur, r.reservation.id);
        })
        // Seuls les refus métier attendus sont tolérés : une autre erreur
        // (interblocage, 500) fait échouer le test (revue).
        .catch((e: unknown) => {
          const attendu = ['STOCK_INSUFFISANT', 'RESERVATION_TERMINEE'];
          if (!(e instanceof ErreurMetier && attendu.includes(e.code))) throw e;
        }),
    ]);
    await Promise.all(ops);
    const v = await variante(variant.id);
    const actives = await base.prisma.reservation.aggregate({
      where: { variantId: variant.id, status: 'active' },
      _sum: { quantity: true },
    });
    expect(actives._sum.quantity ?? 0).toBe(v.reservedQuantity);
    expect(v.reservedQuantity).toBeLessThanOrEqual(v.stockQuantity);
  }, 60_000);
});

describe('F1.10 — les règles', () => {
  it('RR-3 — catalogue 30 min, direct 10 min ; le réglage changé ne touche pas les en-cours', async () => {
    const { variant } = await uneVariante(3);
    const [a, b, c] = await Promise.all([acheteuse(), acheteuse(), acheteuse()]);
    const t = new Date('2026-10-01T10:00:00Z');
    const ra = await reservations.reserver(
      base.prisma,
      a.porteur,
      { variantId: variant.id, quantity: 1, origin: 'catalogue' },
      t,
    );
    const rb = await reservations.reserver(
      base.prisma,
      b.porteur,
      { variantId: variant.id, quantity: 1, origin: 'direct' },
      t,
    );
    expect(ra.reservation.remainingS).toBe(1800);
    expect(rb.reservation.remainingS).toBe(600);
    await base.prisma.setting.update({
      where: { cle: 'duree_reservation_catalogue_s' },
      data: { valeur: '60' },
    });
    try {
      const rc = await reservations.reserver(
        base.prisma,
        c.porteur,
        { variantId: variant.id, quantity: 1, origin: 'catalogue' },
        t,
      );
      expect(rc.reservation.remainingS).toBe(60);
      expect(
        (await reservations.lire(base.prisma, a.porteur, ra.reservation.id, t)).remainingS,
      ).toBe(1800);
    } finally {
      await base.prisma.setting.update({
        where: { cle: 'duree_reservation_catalogue_s' },
        data: { valeur: '1800' },
      });
    }
  });

  it('RR-4 — le même porteur réappuie : 200, la même réservation', async () => {
    const { variant } = await uneVariante(2);
    const a = await acheteuse();
    const r1 = await reserver(a.entetes, variant.id);
    const r2 = await reserver(a.entetes, variant.id);
    expect([r1.statusCode, r2.statusCode]).toEqual([201, 200]);
    expect(r2.json().id).toBe(r1.json().id);
    expect((await variante(variant.id)).reservedQuantity).toBe(1);
  });

  it('RR-5 — stock physique insuffisant : 409, rien en file', async () => {
    const { variant } = await uneVariante(1);
    const a = await acheteuse();
    const r = await reserver(a.entetes, variant.id, { quantity: 2 });
    expect([r.statusCode, r.json().code]).toEqual([409, 'STOCK_INSUFFISANT']);
    expect(await base.prisma.reservation.count({ where: { variantId: variant.id } })).toBe(0);
  });

  it('RR-11 — article masqué, boutique gelée, variante archivée : refusé', async () => {
    const a = await acheteuse();
    const masque = await uneVariante(2, 'hidden');
    expect((await reserver(a.entetes, masque.variant.id)).json().code).toBe(
      'RESERVATION_IMPOSSIBLE',
    );
    const gele = await uneVariante(2);
    await base.prisma.shop.update({ where: { id: gele.shop.id }, data: { salesFrozen: true } });
    expect((await reserver(a.entetes, gele.variant.id)).json().code).toBe('RESERVATION_IMPOSSIBLE');
    const archivee = await uneVariante(0);
    await base.prisma.variant.update({
      where: { id: archivee.variant.id },
      data: { archivedAt: new Date() },
    });
    expect((await reserver(a.entetes, archivee.variant.id)).json().code).toBe(
      'RESERVATION_IMPOSSIBLE',
    );
    // Revue — une variante inconnue : 404, pas « impossible ».
    expect((await reserver(a.entetes, crypto.randomUUID())).json().code).toBe('INTROUVABLE');
    // Revue — un direct inconnu : refusé, pas une 500 de clé étrangère.
    const ok = await uneVariante(2);
    const r = await reserver(a.entetes, ok.variant.id, {
      origin: 'direct',
      liveStreamId: crypto.randomUUID(),
    });
    expect([r.statusCode, r.json().code]).toEqual([409, 'RESERVATION_IMPOSSIBLE']);
  });

  it('les corps HTTP : 201 active, 202 en file (position 1), 409 avec le disponible', async () => {
    const { variant } = await uneVariante(1);
    const [a, b, c] = await Promise.all([acheteuse(), acheteuse(), acheteuse()]);
    const ra = await reserver(a.entetes, variant.id);
    expect(ra.statusCode).toBe(201);
    expect(ra.json()).toMatchObject({ status: 'active', remainingS: 1800, position: null });
    const rb = await reserver(b.entetes, variant.id);
    expect(rb.statusCode).toBe(202);
    expect(rb.json()).toMatchObject({ status: 'queued', remainingS: null, position: 1 });
    const rc = await reserver(c.entetes, variant.id, { quantity: 2 });
    expect(rc.statusCode).toBe(409);
    expect(rc.json()).toMatchObject({ code: 'STOCK_INSUFFISANT' });
  });
});

describe('F1.10 — expiration, annulation, file (RR-6, RR-7)', () => {
  it('le travail expire, rend le stock, sert la file dans l’ordre et prévient', async () => {
    const { variant } = await uneVariante(1);
    const [a, b, c] = await Promise.all([acheteuse(), acheteuse(), acheteuse()]);
    const t0 = new Date('2026-10-01T10:00:00Z');
    const ra = await reservations.reserver(
      base.prisma,
      a.porteur,
      { variantId: variant.id, quantity: 1, origin: 'catalogue' },
      t0,
    );
    const rb = await reservations.reserver(
      base.prisma,
      b.porteur,
      { variantId: variant.id, quantity: 1, origin: 'catalogue' },
      t0,
    );
    const rc = await reservations.reserver(
      base.prisma,
      c.porteur,
      { variantId: variant.id, quantity: 1, origin: 'catalogue' },
      t0,
    );
    expect([rb.reservation.position, rc.reservation.position]).toEqual([1, 2]);
    const t1 = new Date(t0.getTime() + 1801_000);
    expect(await reservations.expirerEchues(base.prisma, t1)).toBeGreaterThanOrEqual(1);
    expect((await reservations.lire(base.prisma, a.porteur, ra.reservation.id, t1)).status).toBe(
      'expired',
    );
    const servie = await reservations.lire(base.prisma, b.porteur, rb.reservation.id, t1);
    expect(servie).toMatchObject({ status: 'active', remainingS: 1800 });
    expect((await reservations.lire(base.prisma, c.porteur, rc.reservation.id, t1)).position).toBe(
      1,
    );
    expect((await variante(variant.id)).reservedQuantity).toBe(1);
    const n = await base.prisma.notification.findMany({
      where: { recipientId: { in: [a.u.id, b.u.id] } },
    });
    expect(n.map((x) => x.type).sort()).toEqual(['reservation.expiree', 'reservation.servie']);
  });

  it('paresseuse : lire une réservation échue l’expire aussitôt, sans le travail', async () => {
    const { variant } = await uneVariante(1);
    const a = await acheteuse();
    const t0 = new Date('2026-10-01T10:00:00Z');
    const r = await reservations.reserver(
      base.prisma,
      a.porteur,
      { variantId: variant.id, quantity: 1, origin: 'direct' },
      t0,
    );
    const l = await reservations.lire(
      base.prisma,
      a.porteur,
      r.reservation.id,
      new Date(t0.getTime() + 601_000),
    );
    expect(l.status).toBe('expired');
    expect((await variante(variant.id)).reservedQuantity).toBe(0);
  });

  it('annuler : rendue, file servie ; une seconde fois : RESERVATION_TERMINEE ; celle d’un autre : 404', async () => {
    const { variant } = await uneVariante(1);
    const [a, b] = await Promise.all([acheteuse(), acheteuse()]);
    const ra = (await reserver(a.entetes, variant.id)).json();
    const rb = (await reserver(b.entetes, variant.id)).json();
    expect(rb.status).toBe('queued');
    expect(
      (
        await app.inject({
          method: 'DELETE',
          url: contrat.PATHS.reservation(ra.id),
          headers: b.entetes,
        })
      ).statusCode,
    ).toBe(404);
    const d = await app.inject({
      method: 'DELETE',
      url: contrat.PATHS.reservation(ra.id),
      headers: a.entetes,
    });
    expect(d.json().status).toBe('cancelled');
    expect(
      (
        await app.inject({
          method: 'GET',
          url: contrat.PATHS.reservation(rb.id),
          headers: b.entetes,
        })
      ).json().status,
    ).toBe('active');
    const d2 = await app.inject({
      method: 'DELETE',
      url: contrat.PATHS.reservation(ra.id),
      headers: a.entetes,
    });
    expect(d2.json().code).toBe('RESERVATION_TERMINEE');
  });
});

describe('F1.10 — la file servie partout (revue)', () => {
  const prendre = (p: reservations.Porteur, variantId: string, quantity: number, t?: Date) =>
    reservations.reserver(base.prisma, p, { variantId, quantity, origin: 'catalogue' }, t);

  it('une demande en file annulée libère la suite (la tête trop grosse bloquait)', async () => {
    const { variant } = await uneVariante(3);
    const [a, b, c] = await Promise.all([acheteuse(), acheteuse(), acheteuse()]);
    await prendre(a.porteur, variant.id, 2);
    const rb = await prendre(b.porteur, variant.id, 2);
    const rc = await prendre(c.porteur, variant.id, 1);
    expect([rb.issue, rc.issue]).toEqual(['enFile', 'enFile']);
    await reservations.annuler(base.prisma, b.porteur, rb.reservation.id);
    expect(await reservations.lire(base.prisma, c.porteur, rc.reservation.id)).toMatchObject({
      status: 'active',
    });
    expect((await variante(variant.id)).reservedQuantity).toBe(3);
  });

  it('une entrée en stock sert la file dans la même transaction', async () => {
    const { variant } = await uneVariante(1);
    const [a, b] = await Promise.all([acheteuse(), acheteuse()]);
    await prendre(a.porteur, variant.id, 1);
    const rb = await prendre(b.porteur, variant.id, 1);
    await base.prisma.$transaction((tx) => stock.entree(tx, variant.id, 1, a.u.id, 'grille'));
    expect(await reservations.lire(base.prisma, b.porteur, rb.reservation.id)).toMatchObject({
      status: 'active',
    });
  });

  it('le stock baisse : la tête qui ne tiendra plus jamais est annulée, la suite servie', async () => {
    const { variant } = await uneVariante(3);
    const [a, b, c] = await Promise.all([acheteuse(), acheteuse(), acheteuse()]);
    await prendre(a.porteur, variant.id, 1);
    const rb = await prendre(b.porteur, variant.id, 3);
    const rc = await prendre(c.porteur, variant.id, 1);
    expect(rb.issue).toBe('enFile');
    await base.prisma.$transaction((tx) => stock.ajuster(tx, variant.id, 2, a.u.id));
    expect((await reservations.lire(base.prisma, b.porteur, rb.reservation.id)).status).toBe(
      'cancelled',
    );
    expect((await reservations.lire(base.prisma, c.porteur, rc.reservation.id)).status).toBe(
      'active',
    );
  });

  it('une demande en file trop ancienne est abandonnée', async () => {
    const { variant } = await uneVariante(1);
    const [a, b] = await Promise.all([acheteuse(), acheteuse()]);
    const t0 = new Date('2026-10-01T10:00:00Z');
    await prendre(a.porteur, variant.id, 1, t0);
    const rb = await prendre(b.porteur, variant.id, 1, t0);
    // 2 h plus tard : la première a expiré depuis longtemps, mais la demande
    // en file a dépassé son plafond — abandonnée AVANT que la file soit
    // servie, la pièce ne lui revient pas.
    const l = await reservations.lire(
      base.prisma,
      b.porteur,
      rb.reservation.id,
      new Date(t0.getTime() + 7201_000),
    );
    expect(l.status).toBe('expired');
  });
});

describe('F1.10 — suspension et consommation (RR-8, RR-9)', () => {
  it('suspendre fige ; reprendre repousse l’échéance de l’écart exact ; suspendue, elle n’expire pas', async () => {
    const { variant } = await uneVariante(1);
    const a = await acheteuse();
    const t0 = new Date('2026-10-01T10:00:00Z');
    const r = await reservations.reserver(
      base.prisma,
      a.porteur,
      { variantId: variant.id, quantity: 1, origin: 'direct' },
      t0,
    );
    const t1 = new Date(t0.getTime() + 100_000);
    await base.prisma.$transaction((tx) => reservations.suspendre(tx, r.reservation.id, t1));
    const t2 = new Date(t0.getTime() + 900_000); // 800 s suspendue, sous le plafond (3900, F4.1)
    await reservations.expirerEchues(base.prisma, t2);
    const figee = await reservations.lire(base.prisma, a.porteur, r.reservation.id, t2);
    expect(figee).toMatchObject({ status: 'active', suspended: true, remainingS: 500 });
    await base.prisma.$transaction((tx) => reservations.reprendre(tx, r.reservation.id, t2));
    const reprise = await reservations.lire(base.prisma, a.porteur, r.reservation.id, t2);
    expect(reprise).toMatchObject({ suspended: false, remainingS: 500 });
  });

  it('suspendue : ne s’annule pas (paiement en cours) ; au-delà du plafond, expire quand même', async () => {
    const { variant } = await uneVariante(1);
    const a = await acheteuse();
    const r = (await reserver(a.entetes, variant.id)).json();
    const t1 = new Date();
    await base.prisma.$transaction((tx) => reservations.suspendre(tx, r.id, t1));
    const d = await app.inject({
      method: 'DELETE',
      url: contrat.PATHS.reservation(r.id),
      headers: a.entetes,
    });
    expect([d.statusCode, d.json().code]).toEqual([409, 'RESERVATION_EN_PAIEMENT']);
    const l = await reservations.lire(
      base.prisma,
      a.porteur,
      r.id,
      new Date(t1.getTime() + 3901_000),
    );
    expect(l.status).toBe('expired');
    expect((await variante(variant.id)).reservedQuantity).toBe(0);
  });

  it('reprendre une réservation qui n’est plus suspendue ni active : RESERVATION_TERMINEE', async () => {
    const { variant } = await uneVariante(1);
    const a = await acheteuse();
    const r = await reservations.reserver(base.prisma, a.porteur, {
      variantId: variant.id,
      quantity: 1,
      origin: 'catalogue',
    });
    await reservations.annuler(base.prisma, a.porteur, r.reservation.id);
    await expect(
      base.prisma.$transaction((tx) => reservations.reprendre(tx, r.reservation.id)),
    ).rejects.toMatchObject({ code: 'RESERVATION_TERMINEE' });
  });

  it('consommer : consumed, stock et réservé baissent, mouvement sale ; échue : refusée', async () => {
    const { variant } = await uneVariante(3);
    const a = await acheteuse();
    const r = await reservations.reserver(base.prisma, a.porteur, {
      variantId: variant.id,
      quantity: 2,
      origin: 'catalogue',
    });
    await base.prisma.$transaction((tx) => reservations.consommer(tx, r.reservation.id, a.u.id));
    expect(await variante(variant.id)).toMatchObject({ stockQuantity: 1, reservedQuantity: 0 });
    const mv = await base.prisma.stockMovement.findMany({ where: { variantId: variant.id } });
    expect(mv).toMatchObject([{ type: 'sale', quantityDelta: -2 }]);
    const b = await acheteuse();
    const t0 = new Date('2026-10-01T10:00:00Z');
    const rb = await reservations.reserver(
      base.prisma,
      b.porteur,
      { variantId: variant.id, quantity: 1, origin: 'direct' },
      t0,
    );
    await expect(
      base.prisma.$transaction((tx) =>
        reservations.consommer(tx, rb.reservation.id, null, new Date(t0.getTime() + 700_000)),
      ),
    ).rejects.toMatchObject({ code: 'RESERVATION_TERMINEE' });
  });
});

describe('F1.10 — invitée (F0.10)', () => {
  it('réserve, lit, annule avec sa session ; sans rien : 401', async () => {
    const { variant } = await uneVariante(1);
    const { jeton } = await creerSessionInvitee(base.prisma);
    const entetes = { 'x-guest-session': jeton };
    const r = await reserver(entetes, variant.id);
    expect(r.statusCode).toBe(201);
    const id = r.json().id;
    expect(
      (
        await app.inject({ method: 'GET', url: contrat.PATHS.reservation(id), headers: entetes })
      ).json().status,
    ).toBe('active');
    expect(
      (
        await app.inject({ method: 'DELETE', url: contrat.PATHS.reservation(id), headers: entetes })
      ).json().status,
    ).toBe('cancelled');
    expect((await reserver({}, variant.id)).statusCode).toBe(401);
  });

  it('la même clé rejouée par un autre porteur ne rend pas la réservation du premier', async () => {
    const { variant } = await uneVariante(2);
    const [a, b] = await Promise.all([acheteuse(), acheteuse()]);
    const k = crypto.randomUUID();
    const payload = { variantId: variant.id, origin: 'catalogue' };
    await app.inject({
      method: 'POST',
      url: contrat.PATHS.reservations,
      headers: { ...a.entetes, 'idempotency-key': k },
      payload,
    });
    const r = await app.inject({
      method: 'POST',
      url: contrat.PATHS.reservations,
      headers: { ...b.entetes, 'idempotency-key': k },
      payload,
    });
    expect(r.statusCode).toBe(422);
  });

  it('une invitée ne voit pas la réservation d’un compte : 404', async () => {
    const { variant } = await uneVariante(1);
    const a = await acheteuse();
    const r = (await reserver(a.entetes, variant.id)).json();
    const { jeton } = await creerSessionInvitee(base.prisma);
    const g = await app.inject({
      method: 'GET',
      url: contrat.PATHS.reservation(r.id),
      headers: { 'x-guest-session': jeton },
    });
    expect(g.statusCode).toBe(404);
  });

  it('rattachement : la réservation invitée ne passe pas sur une variante où le compte a déjà la sienne (RR-4)', async () => {
    const double = await uneVariante(2);
    const seule = await uneVariante(1);
    const a = await acheteuse();
    const { jeton } = await creerSessionInvitee(base.prisma);
    const entetes = { 'x-guest-session': jeton };
    await reserver(a.entetes, double.variant.id);
    await reserver(entetes, double.variant.id);
    await reserver(entetes, seule.variant.id);
    expect(await rattacherInvite(base.prisma, jeton, a.u.id)).toBe(1);
    const vivantes = await base.prisma.reservation.groupBy({
      by: ['variantId'],
      where: { userId: a.u.id, status: { in: ['active', 'queued'] } },
      _count: true,
    });
    expect(vivantes.map((x) => x._count)).toEqual([1, 1]);
  });
});
