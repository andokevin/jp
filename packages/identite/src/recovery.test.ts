/** F0.3 — le formulaire de récupération, sans écran */
import { describe, expect, it } from 'vitest';

import { RecoveryClient } from './recovery-api.js';
import { EMPTY_RECOVERY_FORM, toAmount, toMsisdn, toRecoveryRequest } from './recovery-flow.js';
import { RECOVERY_LABELS } from './recovery-labels.js';

const f = {
  ...EMPTY_RECOVERY_FORM,
  oldEmail: ' Hanta@Gmail.com',
  newEmail: 'hanta.nouvelle@gmail.com',
  firstName: ' Hanta ',
};

describe('F0.3 — toMsisdn', () => {
  it.each([
    ['034 12 345 67', '+261341234567'],
    ['0341234567', '+261341234567'],
    ['261341234567', '+261341234567'],
    ['+261 34 12 345 67', '+261341234567'],
    ['341234567', '+261341234567'],
    ['12345', null],
    ['0441234567', null],
  ])('%s → %s', (texte, attendu) => {
    expect(toMsisdn(texte)).toBe(attendu);
  });
});

describe('F0.3 — toAmount', () => {
  it.each([
    ['50 000', 50000],
    ['50.000 Ar', 50000],
    ['', null],
    ['0', null],
    ['9999999999', null],
  ])('« %s » → %s', (texte, attendu) => {
    expect(toAmount(texte)).toBe(attendu);
  });
});

describe('F0.3 — toRecoveryRequest', () => {
  it('l’essentiel suffit ; les adresses en minuscules, le prénom sans espaces', () => {
    expect(toRecoveryRequest(f)).toEqual({
      oldEmail: 'hanta@gmail.com',
      newEmail: 'hanta.nouvelle@gmail.com',
      firstName: 'Hanta',
    });
  });

  it('les facultatifs remplis partent, normalisés', () => {
    expect(
      toRecoveryRequest({
        ...f,
        lastOrder: ' robe wax ',
        amount: '50 000',
        phone: '034 12 345 67',
      }),
    ).toMatchObject({ lastOrder: 'robe wax', amount: 50000, phone: '+261341234567' });
  });

  it('un facultatif illisible est omis, il ne bloque pas', () => {
    const r = toRecoveryRequest({ ...f, phone: '12', amount: 'beaucoup' });
    expect(r).not.toBeNull();
    expect(r).not.toHaveProperty('phone');
    expect(r).not.toHaveProperty('amount');
  });

  it.each([
    [{ oldEmail: '' }],
    [{ newEmail: 'pas-une-adresse' }],
    [{ firstName: '  ' }],
    [{ newEmail: 'HANTA@gmail.com' }],
  ])('refuse sans l’essentiel : %j', (champ) => {
    expect(toRecoveryRequest({ ...f, ...champ })).toBeNull();
  });
});

describe('F0.3 — RecoveryClient', () => {
  it('aucune route n’envoie de jeton ; les chemins suivent le contrat', async () => {
    const appels: { url: string; init: RequestInit | undefined }[] = [];
    const f2 = (async (url: string, init?: RequestInit) => {
      appels.push({ url, init });
      return {
        ok: true,
        status: 200,
        json: async () => ({ numero: 'REC-AAAAAAAA', status: 'pending', answerAt: 1 }),
      };
    }) as unknown as typeof fetch;
    const c = new RecoveryClient({ base: '', fetch: f2 });
    await c.status('REC-AAAAAAAA');
    await c.sendCode('REC-AAAAAAAA');
    expect(appels.map((a) => a.url)).toEqual([
      '/identite/recuperation/REC-AAAAAAAA',
      '/identite/recuperation/REC-AAAAAAAA/code',
    ]);
    for (const a of appels) expect(a.init?.headers).not.toHaveProperty('Authorization');
  });
});

describe('F0.3 — microcopie', () => {
  it('les deux langues ont les mêmes clés, aucune vide ; le recours est dit (DP-05)', () => {
    expect(Object.keys(RECOVERY_LABELS.mg).sort()).toEqual(Object.keys(RECOVERY_LABELS.fr).sort());
    for (const l of ['fr', 'mg'] as const)
      for (const v of Object.values(RECOVERY_LABELS[l])) expect(v.trim()).not.toBe('');
    expect(RECOVERY_LABELS.fr.noAppeal).toContain('pas de recours');
  });
});
