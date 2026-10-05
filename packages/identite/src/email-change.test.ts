/** F0.15 — « Changer mon email », sans écran ni réseau */
import { describe, expect, it } from 'vitest';
import type { emailChange } from '@jp/contracts';

import { EmailChangeClient } from './email-change-api.js';
import {
  canResendEmailChange,
  canSubmitEmailChange,
  emailChangeCode,
  frieze,
  fromServer,
  initialEmailChangeState,
  isSameAddress,
  reduceEmailChange,
  type EmailChangeAction,
  type EmailChangeUiState,
} from './email-change-flow.js';
import { EMAIL_CHANGE_LABELS } from './email-change-labels.js';

const suite = (s: EmailChangeUiState, ...a: EmailChangeAction[]) => a.reduce(reduceEmailChange, s);
const T = 1_800_000_000_000;
const req = (
  step: emailChange.EmailChangeStep,
  newEmail: string | null = null,
): emailChange.EmailChangeRequest => ({ step, newEmail, expiresAt: T + 1_800_000 });
const charge = (request: emailChange.EmailChangeRequest | null) =>
  suite(initialEmailChangeState, {
    type: 'loaded',
    state: { email: 'hanta@gmail.com', request },
  });
const six = (s: EmailChangeUiState) =>
  [0, 1, 2, 3, 4, 5].reduce(
    (acc, i) => reduceEmailChange(acc, { type: 'set-box', index: i, text: String(i + 1) }),
    s,
  );

describe('F0.15 — reprendre au bon pas (RE-4)', () => {
  it('le pas se déduit de la demande ouverte', () => {
    expect(fromServer(null)).toBe('start');
    expect(fromServer(req('requested'))).toBe('old-code');
    expect(fromServer(req('old_verified'))).toBe('new');
    expect(fromServer(req('old_verified', 'n@jp.mg'))).toBe('new-code');
  });

  it('la frise : 1, 1, 2, 3, puis rien', () => {
    expect(['start', 'old-code', 'new', 'new-code', 'done'].map((s) => frieze(s as never))).toEqual(
      [1, 1, 2, 3, null],
    );
  });

  it('au pas 3 repris, l’adresse où le code est parti est connue', () => {
    expect(charge(req('old_verified', 'n@jp.mg'))).toMatchObject({
      step: 'new-code',
      newEmail: 'n@jp.mg',
    });
  });
});

describe('F0.15 — les pas', () => {
  it('envoyer, saisir six chiffres, vérifier, puis la nouvelle adresse', () => {
    let s = charge(null);
    expect(canSubmitEmailChange(s, T)).toBe(true);
    s = suite(
      s,
      { type: 'send-start' },
      { type: 'sent', sent: { ...req('requested'), expiresInS: 600 }, now: T },
    );
    expect(s.step).toBe('old-code');
    expect(canSubmitEmailChange(s, T)).toBe(false);
    s = six(s);
    expect(emailChangeCode(s)).toBe('123456');
    expect(canSubmitEmailChange(s, T)).toBe(true);
    s = suite(s, { type: 'send-start' }, { type: 'old-verified' });
    expect(s).toMatchObject({ step: 'new', pending: false });
  });

  it('la même adresse que l’actuelle ne part pas', () => {
    const s = suite(charge(req('old_verified')), { type: 'set-new', value: ' Hanta@Gmail.com ' });
    expect(isSameAddress(s)).toBe(true);
    expect(canSubmitEmailChange(s, T)).toBe(false);
  });

  it('« Modifier » au pas 3 ramène au champ, l’adresse gardée', () => {
    const s = suite(charge(req('old_verified', 'n@jp.mg')), { type: 'edit-new' });
    expect(s).toMatchObject({ step: 'new', newEmail: 'n@jp.mg' });
  });

  it('renvoi : un par minute', () => {
    const s = suite(charge(null), {
      type: 'sent',
      sent: { ...req('requested'), expiresInS: 600 },
      now: T,
    });
    expect(canResendEmailChange(s, T + 30_000)).toBe(false);
    expect(canResendEmailChange(s, T + 60_000)).toBe(true);
  });
});

describe('F0.15 — les refus (design §3)', () => {
  it('RE-3 — adresse prise au pas 3 : retour au champ, vidé', () => {
    const s = suite(six(charge(req('old_verified', 'prise@jp.mg'))), {
      type: 'failed',
      failure: { code: 'EMAIL_INDISPONIBLE', message: 'Adresse inutilisable.' },
      now: T,
    });
    expect(s).toMatchObject({ step: 'new', newEmail: '' });
    expect(s.failure?.message).toBe('Adresse inutilisable.');
  });

  it('demande expirée ou remplacée : retour au pas 1', () => {
    const s = suite(charge(req('requested')), {
      type: 'failed',
      failure: { code: 'CHANGEMENT_ABSENT', message: 'x' },
      now: T,
    });
    expect(s.step).toBe('start');
  });

  it('un code faux garde les chiffres ; un 429 éteint le bouton le temps dit', () => {
    const avec = six(charge(req('requested')));
    const faux = suite(avec, {
      type: 'failed',
      failure: { code: 'OTP_INVALIDE', message: '2 essais' },
      now: T,
    });
    expect(emailChangeCode(faux)).toBe('123456');
    const debit = suite(avec, {
      type: 'failed',
      failure: { code: 'DEBIT_DEPASSE', message: 'x', retryAfterS: 30 },
      now: T,
    });
    expect(canSubmitEmailChange(debit, T + 10_000)).toBe(false);
    expect(canSubmitEmailChange(debit, T + 31_000)).toBe(true);
  });
});

describe('F0.15 — EmailChangeClient', () => {
  function fauxFetch(statut: number, corps: unknown, entetes: Record<string, string> = {}) {
    const appels: { url: string; method: string | undefined; body: unknown }[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      appels.push({
        url,
        method: init?.method,
        body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      });
      return {
        ok: statut < 300,
        status: statut,
        headers: { get: (k: string) => entetes[k.toLowerCase()] ?? null },
        json: async () => corps,
      };
    }) as unknown as typeof fetch;
    return { f, appels };
  }

  it('chaque pas sur son chemin', async () => {
    const sent = { ...req('requested'), expiresInS: 600 };
    const a = fauxFetch(202, sent);
    await new EmailChangeClient({ base: '', fetch: a.f }).start();
    const b = fauxFetch(200, { email: 'x@jp.mg' });
    await new EmailChangeClient({ base: '', fetch: b.f }).contest('t'.repeat(43));
    expect(a.appels[0]).toMatchObject({ url: '/moi/email/changement', method: 'POST' });
    expect(b.appels[0]).toMatchObject({
      url: '/identite/email/contester',
      body: { token: 't'.repeat(43) },
    });
  });

  it('un 429 porte son Retry-After', async () => {
    const a = fauxFetch(429, { code: 'DEBIT_DEPASSE', message: 'x' }, { 'retry-after': '42' });
    await expect(new EmailChangeClient({ base: '', fetch: a.f }).start()).rejects.toMatchObject({
      status: 429,
      retryAfterS: 42,
    });
  });
});

describe('F0.15 — microcopie', () => {
  it('les deux langues ont les mêmes clés, aucune vide', () => {
    expect(Object.keys(EMAIL_CHANGE_LABELS.mg).sort()).toEqual(
      Object.keys(EMAIL_CHANGE_LABELS.fr).sort(),
    );
    for (const l of ['fr', 'mg'] as const) {
      for (const v of Object.values(EMAIL_CHANGE_LABELS[l])) expect(v.trim()).not.toBe('');
    }
  });
});
