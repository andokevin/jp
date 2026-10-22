/** F1.10 — la réservation côté écran : libellés, annonces, client (RR-10, D1) */
import { describe, expect, it } from 'vitest';
import { ApiRequestFailed } from '@jp/identite';

import { ClientReservation } from './api.js';
import { annonce, LIBELLES_ACHAT, texteFile } from './libelles.js';
import { delaiAvantRelecture, SuiviReponses } from './suivi.js';

describe('F1.10 — libellés', () => {
  it('le malgache a toutes les clés du français', () => {
    expect(Object.keys(LIBELLES_ACHAT.mg).sort()).toEqual(Object.keys(LIBELLES_ACHAT.fr).sort());
  });

  it('le lecteur d’écran : à chaque minute ronde et à 30 s, jamais à chaque seconde', () => {
    const fr = LIBELLES_ACHAT.fr;
    expect(annonce(fr, 240)).toBe('Plus que 4 min 0 s');
    expect(annonce(fr, 30)).toBe('Plus que 0 min 30 s');
    expect(annonce(fr, 239)).toBeNull();
    expect(annonce(fr, 0)).toBeNull();
  });
});

describe('F1.10 — suivi (revue)', () => {
  it('une réponse plus ancienne que la dernière requête est jetée', () => {
    const s = new SuiviReponses();
    const relecture = s.demander();
    const annulation = s.demander();
    expect(s.accepter(annulation)).toBe(true);
    expect(s.accepter(relecture)).toBe(false);
  });

  it('relire à l’échéance comptée depuis la réception ; rien si en file ou suspendue', () => {
    const r = { status: 'active', suspended: false, remainingS: 10 } as never;
    expect(delaiAvantRelecture(r, 1000, 4000)).toBe(7500);
    expect(delaiAvantRelecture(r, 1000, 99_000)).toBe(0);
    expect(delaiAvantRelecture({ ...(r as object), suspended: true } as never, 0, 0)).toBeNull();
    expect(
      delaiAvantRelecture({ status: 'queued', suspended: false, remainingS: null } as never, 0, 0),
    ).toBeNull();
  });

  it('la file : « la prochaine » en tête, le rang ensuite', () => {
    const fr = LIBELLES_ACHAT.fr;
    expect(texteFile(fr, 1)).toMatch(/^Vous êtes la prochaine/);
    expect(texteFile(fr, 3)).toMatch(/^Vous êtes 3ᵉ/);
  });
});

describe('F1.10 — ClientReservation', () => {
  const faux = (status: number, corps: unknown) => {
    const appels: RequestInit[] = [];
    const f = (async (_u: string, init: RequestInit) => {
      appels.push(init);
      return new Response(JSON.stringify(corps), { status });
    }) as unknown as typeof fetch;
    return { f, appels };
  };
  const R = {
    id: '0192f0a0-0000-7000-8000-000000000001',
    variantId: '0192f0a0-0000-7000-8000-000000000002',
    quantity: 1,
    status: 'active',
    origin: 'catalogue',
    expiresAt: '2026-10-01T10:30:00.000Z',
    remainingS: 1800,
    position: null,
    suspended: false,
  };

  it('sans compte : la session invitée ; avec : le jeton, jamais les deux', async () => {
    const a = faux(201, R);
    await new ClientReservation({
      base: '',
      token: () => null,
      guestToken: () => 'g'.repeat(43),
      fetch: a.f,
    }).reserver({
      variantId: R.variantId,
      quantity: 1,
      origin: 'catalogue',
    });
    const h1 = a.appels[0]!.headers as Record<string, string>;
    expect(h1['X-Guest-Session']).toBe('g'.repeat(43));
    expect(h1['Authorization']).toBeUndefined();
    expect(h1['Idempotency-Key']).toBeDefined();
    const b = faux(200, R);
    await new ClientReservation({
      base: '',
      token: () => 'jeton',
      guestToken: () => 'g'.repeat(43),
      fetch: b.f,
    }).lire(R.id);
    const h2 = b.appels[0]!.headers as Record<string, string>;
    expect(h2['Authorization']).toBe('Bearer jeton');
    expect(h2['X-Guest-Session']).toBeUndefined();
  });

  it('rupture : l’enveloppe du serveur remonte', async () => {
    const c = new ClientReservation({
      base: '',
      token: () => 't',
      fetch: faux(409, { code: 'STOCK_INSUFFISANT', message: 'Désolé, plus que 0.' }).f,
    });
    await expect(
      c.reserver({ variantId: R.variantId, quantity: 1, origin: 'catalogue' }),
    ).rejects.toBeInstanceOf(ApiRequestFailed);
  });
});
