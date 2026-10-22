/** Lot MVP 3 — la boîte de notifications côté écran. Spec : docs/specs/F13.3-notifications.md */
import { describe, expect, it } from 'vitest';

import { ClientNotifications } from './api.js';
import { LIBELLES_NOTIFICATIONS } from './libelles.js';
import { ecranDe, libelleEntree, quand } from './vue.js';
import { estJetonExpo, plateformePush, projetExpo } from './push-vue.js';

const fr = LIBELLES_NOTIFICATIONS.fr;
const ID = '01920000-0000-7000-8000-000000000042';

describe('Lot MVP 3 — la boîte (écran)', () => {
  it('chaque cible ouvre son écran ; sans cible, rien', () => {
    expect(ecranDe({ kind: 'commande', id: ID })).toEqual({
      pathname: '/commande/[id]',
      params: { id: ID },
    });
    expect(ecranDe({ kind: 'commandeRecue', id: ID })?.pathname).toBe('/boutique/commandes/[id]');
    expect(ecranDe({ kind: 'remiseBoutique', id: ID })?.pathname).toBe(
      '/boutique/commandes/remise/[id]',
    );
    expect(ecranDe({ kind: 'article', id: ID })?.pathname).toBe('/article/[id]');
    expect(ecranDe(null)).toBeNull();
  });

  it('« à l’instant », minutes, heures, hier, puis la date (Madagascar)', () => {
    const m = new Date('2026-10-21T12:00:00Z');
    expect(quand('2026-10-21T11:59:40Z', m, fr)).toBe('à l’instant');
    expect(quand('2026-10-21T11:55:00Z', m, fr)).toBe('il y a 5 min');
    expect(quand('2026-10-21T09:00:00Z', m, fr)).toBe('il y a 3 h');
    expect(quand('2026-10-20T10:00:00Z', m, fr)).toBe('hier');
    expect(quand('2026-08-13T22:30:00Z', m, fr)).toBe('14 août');
  });

  it('l’entrée de l’accueil : le compte des non lues, 99+ au-delà', () => {
    expect(libelleEntree(0, fr)).toBe('Notifications');
    expect(libelleEntree(3, fr)).toBe('Notifications (3)');
    expect(libelleEntree(150, fr)).toBe('Notifications (99+)');
  });

  it('le client : GET la boîte, POST lues (une liste, ou toutes)', async () => {
    const appels: [string, string, string | null][] = [];
    const c = new ClientNotifications({
      base: 'https://api.test',
      token: () => 'jeton',
      fetch: (async (url: string, init: RequestInit) => {
        appels.push([init.method ?? 'GET', url, (init.body as string | undefined) ?? null]);
        return new Response(
          JSON.stringify(init.method === 'POST' ? { unread: 0 } : { items: [], unread: 0 }),
          {
            status: 200,
          },
        );
      }) as unknown as typeof fetch,
    });
    expect((await c.lister()).unread).toBe(0);
    expect(await c.lire([ID])).toBe(0);
    await c.lire();
    expect(appels).toEqual([
      ['GET', 'https://api.test/notifications', null],
      ['POST', 'https://api.test/notifications/lues', JSON.stringify({ ids: [ID] })],
      ['POST', 'https://api.test/notifications/lues', '{}'],
    ]);
  });
});

// ── F13.3 — la poussée (logique pure) ────────────────────────────────────────

describe('F13.3 — push-vue', () => {
  it('projetExpo : l’identifiant d’extra.eas, ou null sans lui', () => {
    expect(projetExpo({ extra: { eas: { projectId: 'abc-123' } } })).toBe('abc-123');
    expect(projetExpo({ extra: {} })).toBeNull();
    expect(projetExpo(null)).toBeNull();
    expect(projetExpo({ extra: { eas: { projectId: '' } } })).toBeNull();
  });

  it('plateformePush : android et ios seulement', () => {
    expect(plateformePush('android')).toBe('android');
    expect(plateformePush('ios')).toBe('ios');
    expect(plateformePush('web')).toBeNull();
  });

  it('estJetonExpo : le même motif que l’API', () => {
    expect(estJetonExpo('ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]')).toBe(true);
    expect(estJetonExpo('ExpoPushToken[abc]')).toBe(true);
    expect(estJetonExpo('fcm:abc')).toBe(false);
  });
});
