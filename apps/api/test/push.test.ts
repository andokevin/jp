/**
 * F13.3 (lot MVP 3) — la poussée sur le téléphone (docs/specs/F13.3-push.md §5).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { notification as contrat } from '@jp/contracts';
import { creerServeur } from '../src/plateforme/serveur.js';
import { Limiteur } from '../src/plateforme/debit.js';
import { enregistrerRoutesNotification } from '../src/modules/notification/routes.js';
import {
  expoPush,
  pousser,
  type FournisseurPush,
  type MessagePush,
} from '../src/modules/notification/index.js';
import { URL_EXPO_PUSH } from '../src/modules/notification/push.js';
import { demarrerBase, type BaseDeTest } from './conteneur.js';
import { enTeteBearer, ouvrirUneSession, unEmailNeuf } from './fixtures.js';

let base: BaseDeTest;
let app: FastifyInstance;

beforeAll(async () => {
  base = await demarrerBase();
  app = await creerServeur({
    db: base.prisma,
    journaux: false,
    modules: (f, db) => enregistrerRoutesNotification(f, db, new Limiteur()),
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await base?.arreter();
});

const jeton = () => `ExponentPushToken[${crypto.randomUUID()}]`;

async function compte() {
  const u = await base.prisma.user.create({ data: { email: unEmailNeuf('push') } });
  const s = await ouvrirUneSession(base.prisma, u.id);
  return { id: u.id, sessionId: s.sessionId, entetes: enTeteBearer(s.jetonAcces) };
}

const enregistrer = (entetes: Record<string, string>, token: string) =>
  app.inject({
    method: 'PUT',
    url: contrat.PATHS.appareil,
    headers: entetes,
    payload: { token, platform: 'android' },
  });

describe('F13.3 — les appareils', () => {
  it('un jeton s’enregistre ; reconnecté sous un autre compte, il change de propriétaire', async () => {
    const a = await compte();
    const b = await compte();
    const t = jeton();
    expect((await enregistrer(a.entetes, t)).statusCode).toBe(200);
    expect((await enregistrer(a.entetes, t)).statusCode).toBe(200);
    expect(await base.prisma.pushToken.count({ where: { token: t } })).toBe(1);
    await enregistrer(b.entetes, t);
    expect((await base.prisma.pushToken.findUniqueOrThrow({ where: { token: t } })).userId).toBe(
      b.id,
    );
  });

  it('un jeton qui n’est pas un jeton Expo : 400 ; sans session : 401', async () => {
    const a = await compte();
    expect((await enregistrer(a.entetes, 'n-importe-quoi')).statusCode).toBe(400);
    const r = await app.inject({
      method: 'PUT',
      url: contrat.PATHS.appareil,
      payload: { token: jeton(), platform: 'android' },
    });
    expect(r.statusCode).toBe(401);
  });

  it('à la déconnexion : retiré pour ce compte seulement', async () => {
    const a = await compte();
    const b = await compte();
    const t = jeton();
    await enregistrer(a.entetes, t);
    const retrait = (entetes: Record<string, string>) =>
      app.inject({
        method: 'POST',
        url: contrat.PATHS.appareilRetrait,
        headers: entetes,
        payload: { token: t },
      });
    await retrait(b.entetes);
    expect(await base.prisma.pushToken.count({ where: { token: t } })).toBe(1);
    expect((await retrait(a.entetes)).statusCode).toBe(200);
    expect(await base.prisma.pushToken.count({ where: { token: t } })).toBe(0);
  });
});

describe('F13.3 — l’envoi', () => {
  it('chaque notification in-app fraîche part vers chaque appareil, une fois ; les jetons morts sont retirés', async () => {
    const maintenant = new Date();
    const avec = await compte();
    const sans = await compte();
    const [t1, t2, coupe] = [jeton(), jeton(), jeton()];
    await enregistrer(avec.entetes, t1);
    await enregistrer(avec.entetes, t2);
    // D4 — un troisième appareil, dont la session a été coupée : il ne reçoit rien.
    const autre = await ouvrirUneSession(base.prisma, avec.id);
    await enregistrer(enTeteBearer(autre.jetonAcces), coupe);
    await base.prisma.session.update({
      where: { id: autre.sessionId },
      data: { revokedAt: new Date(), revokedReason: 'test' },
    });

    const notif = (recipientId: string, channel: 'in_app' | 'email', createdAt: Date) =>
      base.prisma.notification.create({
        data: {
          recipientId,
          channel,
          type: 'commande.shipped',
          title: 'Expédiée',
          body: 'La #1042 est partie.',
          data: { orderId: 'o-1' },
          createdAt,
        },
      });
    const fraiche = await notif(avec.id, 'in_app', new Date(maintenant.getTime() - 60_000));
    await notif(sans.id, 'in_app', new Date(maintenant.getTime() - 60_000));
    const vieille = await notif(avec.id, 'in_app', new Date(maintenant.getTime() - 2 * 86_400_000));
    await notif(avec.id, 'email', new Date(maintenant.getTime() - 60_000));

    const envoyes: MessagePush[] = [];
    const faux: FournisseurPush = {
      envoyer: async (m) => {
        envoyes.push(...m);
        return m.map((x) =>
          x.to === t2 ? { ok: false as const, appareilMort: true } : { ok: true as const },
        );
      },
    };

    const bilan = await pousser(base.prisma, faux, maintenant);
    expect(bilan).toEqual({ notifications: 2, messages: 2, jetonsRetires: 1, paquetsEchoues: 0 });
    expect(envoyes.map((m) => m.to).sort()).toEqual([t1, t2].sort());
    expect(envoyes[0]).toMatchObject({
      title: 'Expédiée',
      body: 'La #1042 est partie.',
      data: { notificationId: fraiche.id, orderId: 'o-1' },
    });
    expect(await base.prisma.pushToken.count({ where: { token: t2 } })).toBe(0);
    expect(
      (await base.prisma.notification.findUniqueOrThrow({ where: { id: fraiche.id } })).sentAt,
    ).toEqual(maintenant);
    // Trop vieille : jamais poussée, elle attend dans la boîte.
    expect(
      (await base.prisma.notification.findUniqueOrThrow({ where: { id: vieille.id } })).sentAt,
    ).toBeNull();

    // Rejoué : rien ne repart.
    envoyes.length = 0;
    expect((await pousser(base.prisma, faux, maintenant)).notifications).toBe(0);
    expect(envoyes).toHaveLength(0);
  });

  it('Expo en panne : compté, et la notification n’est pas repoussée (au plus une fois)', async () => {
    const maintenant = new Date();
    const a = await compte();
    await enregistrer(a.entetes, jeton());
    await base.prisma.notification.create({
      data: {
        recipientId: a.id,
        channel: 'in_app',
        type: 't',
        title: 't',
        body: 'b',
        createdAt: new Date(maintenant.getTime() - 1_000),
      },
    });
    const panne: FournisseurPush = {
      envoyer: async () => {
        throw new Error('503');
      },
    };
    expect((await pousser(base.prisma, panne, maintenant)).paquetsEchoues).toBe(1);
    expect((await pousser(base.prisma, panne, maintenant)).notifications).toBe(0);
  });
});

describe('expoPush — la requête', () => {
  it('POST /--/api/v2/push/send : un tableau, le son et le canal ; les reçus dans l’ordre', async () => {
    let corps: unknown;
    let url = '';
    const faux = (async (u: string, init: RequestInit) => {
      url = u;
      corps = JSON.parse(init.body as string);
      return new Response(
        JSON.stringify({
          data: [
            { status: 'ok', id: 'r1' },
            { status: 'error', details: { error: 'DeviceNotRegistered' } },
            { status: 'error', details: { error: 'MessageTooBig' } },
          ],
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;
    const m = (to: string) => ({ to, title: 't', body: 'b', data: {} });
    const recus = await expoPush({ fetch: faux }).envoyer([m('a'), m('b'), m('c')]);
    expect(url).toBe(URL_EXPO_PUSH);
    expect((corps as object[])[0]).toEqual({ ...m('a'), sound: 'default', channelId: 'default' });
    expect(recus).toEqual([
      { ok: true },
      { ok: false, appareilMort: true },
      { ok: false, appareilMort: false },
    ]);
  });

  it('une réponse en erreur lève', async () => {
    const faux = (async () => new Response('{}', { status: 500 })) as unknown as typeof fetch;
    await expect(expoPush({ fetch: faux }).envoyer([])).rejects.toThrow(/500/);
  });
});
