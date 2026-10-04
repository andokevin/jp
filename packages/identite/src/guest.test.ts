/** F0.10 — l'invité, sans écran */
import { describe, expect, it } from 'vitest';
import type { auth } from '@jp/contracts';

import {
  GUEST_INTENT_TTL_MS,
  GUEST_TOKEN_MIN_REMAINING_MS,
  GuestClient,
  guestTokenToAttach,
  makeGuestIntent,
  parseGuestIntent,
  parseStoredGuest,
  resumeTarget,
  shouldForgetGuestToken,
  usableGuestToken,
} from './guest.js';
import { GUEST_LABELS } from './guest-labels.js';

const JETON = 'a'.repeat(43);
const T = 1_800_000_000_000;

describe('F0.10 — le jeton rangé', () => {
  it('réutilisé pour un « Je prends » s’il lui reste au moins une réservation', () => {
    const rangé = { token: JETON, expiresAt: T + GUEST_TOKEN_MIN_REMAINING_MS };
    expect(usableGuestToken(rangé, T)).toBe(JETON);
    expect(usableGuestToken(rangé, T + 1)).toBeNull();
    expect(usableGuestToken(null, T)).toBeNull();
  });

  it('joint à la connexion tant qu’il n’a pas expiré — même trop court pour réserver', () => {
    const rangé = { token: JETON, expiresAt: T + 60_000 };
    expect(usableGuestToken(rangé, T)).toBeNull();
    expect(guestTokenToAttach(rangé, T)).toBe(JETON);
    expect(guestTokenToAttach(rangé, T + 60_000)).toBeNull();
  });

  it('oublié dès que le serveur l’a reçu, qu’il ait rattaché ou non (RI-6)', () => {
    const session = { token: 't', expiresAt: T, user: {} } as unknown as auth.SessionResponse;
    expect(shouldForgetGuestToken(session)).toBe(false);
    expect(shouldForgetGuestToken({ ...session, guestReservationsAttached: 0 })).toBe(true);
    expect(shouldForgetGuestToken({ ...session, guestReservationsAttached: 2 })).toBe(true);
  });

  it.each([
    [null],
    ['pas du json'],
    ['[]'],
    [JSON.stringify({ token: 'court', expiresAt: T })],
    [JSON.stringify({ token: JETON, expiresAt: 'demain' })],
  ])('une valeur illisible rend null sans lever : %s', (brut) => {
    expect(parseStoredGuest(brut)).toBeNull();
  });

  it('relit ce qui a été rangé', () => {
    expect(parseStoredGuest(JSON.stringify({ token: JETON, expiresAt: T }))).toEqual({
      token: JETON,
      expiresAt: T,
    });
  });
});

describe('F0.10 — l’intention de reprise (RI-7)', () => {
  const entree = { path: '/article/robe', articleId: 'robe', variantId: 'v-m', quantity: 2 };

  it('ramène au même écran avec l’article, la taille et la quantité', () => {
    const intent = makeGuestIntent(entree, T);
    expect(resumeTarget(intent, T + 60_000, 1)).toEqual({
      pathname: '/article/robe',
      params: { article: 'robe', variante: 'v-m', quantite: '2' },
    });
  });

  it('sans variante, pas de paramètre `variante`', () => {
    const intent = makeGuestIntent({ ...entree, variantId: null }, T);
    expect(resumeTarget(intent, T, 1)?.params).toEqual({ article: 'robe', quantite: '2' });
  });

  it('aucune réservation reprise : pas de retour sur la fiche', () => {
    const intent = makeGuestIntent(entree, T);
    expect(resumeTarget(intent, T, 0)).toBeNull();
    expect(resumeTarget(intent, T, undefined)).toBeNull();
  });

  it('au-delà de 30 minutes, ou datée du futur, elle est jetée', () => {
    const intent = makeGuestIntent(entree, T);
    expect(resumeTarget(intent, T + GUEST_INTENT_TTL_MS, 1)).not.toBeNull();
    expect(resumeTarget(intent, T + GUEST_INTENT_TTL_MS + 1, 1)).toBeNull();
    expect(resumeTarget(intent, T - 1, 1)).toBeNull();
    expect(resumeTarget(null, T, 1)).toBeNull();
  });

  it.each([
    [{ ...entree, path: 'article/robe' }],
    [{ ...entree, articleId: '' }],
    [{ ...entree, quantity: 0 }],
    [{ ...entree, quantity: 1.5 }],
  ])('refuse une intention qui ne mène nulle part : %j', (mauvaise) => {
    expect(makeGuestIntent(mauvaise, T)).toBeNull();
  });

  it('survit à un aller-retour par le stockage, et refuse ce qui est illisible', () => {
    const intent = makeGuestIntent(entree, T);
    expect(parseGuestIntent(JSON.stringify(intent))).toEqual(intent);
    expect(parseGuestIntent('{')).toBeNull();
    expect(parseGuestIntent(JSON.stringify({ ...intent, variantId: 3 }))).toBeNull();
    expect(parseGuestIntent(JSON.stringify({ ...intent, quantity: -1 }))).toBeNull();
  });
});

describe('F0.10 — GuestClient', () => {
  it('POST /invites sans Authorization, et relit la réponse', async () => {
    const appels: { url: string; init: RequestInit | undefined }[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      appels.push({ url, init });
      return {
        ok: true,
        status: 201,
        json: async () => ({ guestToken: JETON, expiresAt: T }),
      };
    }) as unknown as typeof fetch;
    const r = await new GuestClient({ base: 'https://api.jp.mg', fetch: f }).create();
    expect(r).toEqual({ token: JETON, expiresAt: T });
    expect(appels[0]?.url).toBe('https://api.jp.mg/invites');
    expect(appels[0]?.init?.method).toBe('POST');
    expect(appels[0]?.init?.headers).not.toHaveProperty('Authorization');
  });
});

describe('F0.10 — microcopie', () => {
  it('les deux langues ont les mêmes clés, aucune vide', () => {
    expect(Object.keys(GUEST_LABELS.mg).sort()).toEqual(Object.keys(GUEST_LABELS.fr).sort());
    for (const l of ['fr', 'mg'] as const)
      for (const v of Object.values(GUEST_LABELS[l])) expect(v.trim()).not.toBe('');
  });
});
