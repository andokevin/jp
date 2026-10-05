/** F0.16 — le champ téléphone, sans écran ni réseau */
import { describe, expect, it } from 'vitest';

import {
  canSendPhone,
  canSkipPhone,
  canVerifyPhone,
  formatPhone,
  initialPhoneState,
  reducePhone,
  skipCountdownS,
  type PhoneAction,
  type PhoneUiState,
} from './phone-flow.js';
import * as flow from './phone-flow.js';
import { PHONE_LABELS } from './phone-labels.js';

const T = 1_800_000_000_000;
const suite = (s: PhoneUiState, ...a: PhoneAction[]) => a.reduce(reducePhone, s);
const vide = suite(initialPhoneState, { type: 'loaded', state: { phone: null, verified: false } });
const envoye = suite(
  vide,
  { type: 'set-input', value: '0341234567' },
  {
    type: 'sent',
    sent: { phone: '0341234567', verified: false, expiresInS: 600, skipAfterS: 60 },
    now: T,
  },
);

describe('F0.16 — le masque (design §1)', () => {
  it.each([
    ['0341234567', '034 12 345 67'],
    ['034', '034'],
    ['03412', '034 12'],
    ['+261341234567', '034 12 345 67'],
    ['034 12 345 67 89', '034 12 345 67'],
    ['3412', '034 12'],
    ['+2613', '+2613'],
    ['+261 34 12 345', '+2613412345'],
  ])('%s → %s', (saisie, attendu) => {
    expect(formatPhone(saisie)).toBe(attendu);
  });
});

describe('F0.16 — les états', () => {
  it('vide : « Vérifier » éteint tant que le numéro n’est pas lisible', () => {
    expect(canSendPhone(suite(vide, { type: 'set-input', value: '034 12' }), T)).toBe(false);
    expect(canSendPhone(suite(vide, { type: 'set-input', value: '034 12 345 67' }), T)).toBe(true);
  });

  it('code envoyé : six chiffres, puis confirmer', () => {
    expect(envoye.step).toBe('code-sent');
    expect(canVerifyPhone(envoye)).toBe(false);
    const plein = [0, 1, 2, 3, 4, 5].reduce(
      (s, i) => reducePhone(s, { type: 'set-box', index: i, text: '1' }),
      envoye,
    );
    expect(canVerifyPhone(plein)).toBe(true);
  });

  it('RT-3 — « Continuer sans vérifier » à 60 s, pas avant', () => {
    expect(canSkipPhone(envoye, T + 59_000)).toBe(false);
    expect(skipCountdownS(envoye, T + 13_000)).toBe(47);
    expect(canSkipPhone(envoye, T + 60_000)).toBe(true);
    expect(suite(envoye, { type: 'skip' }).step).toBe('skipped');
  });

  it('R-C16 — le SMS n’est pas parti AU PREMIER envoi : continuer tout de suite', () => {
    const s = suite(
      vide,
      { type: 'set-input', value: '0341234567' },
      {
        type: 'failed',
        failure: { code: 'SMS_INDISPONIBLE', message: 'x' },
        now: T,
      },
    );
    expect(s.saved).toBe('0341234567');
    expect(canSkipPhone(s, T)).toBe(true);
  });

  it('R-C16 — enregistré sans SMS (débit du numéro) : continuer tout de suite', () => {
    const s = suite(
      vide,
      { type: 'set-input', value: '0341234567' },
      {
        type: 'sent',
        sent: { phone: '0341234567', verified: false, expiresInS: null, skipAfterS: 60 },
        now: T,
      },
    );
    expect(canSkipPhone(s, T)).toBe(true);
  });

  it('revue — un autre numéro tapé après l’envoi : ni décompte, ni « continuer »', () => {
    const s = suite(envoye, { type: 'set-input', value: '0331234567' });
    expect(s.sentAt).toBeNull();
    expect(canSkipPhone(s, T + 120_000)).toBe(false);
  });

  it('RT-6 — déjà vérifié à l’ouverture : prérempli, vérifié, aucun code', () => {
    const s = suite(initialPhoneState, {
      type: 'loaded',
      state: { phone: '0341234567', verified: true },
    });
    expect(s).toMatchObject({ step: 'verified', input: '034 12 345 67' });
  });

  it('RT-5 — modifier le numéro vérifié revient à « non vérifié »', () => {
    const verifie = suite(initialPhoneState, {
      type: 'loaded',
      state: { phone: '0341234567', verified: true },
    });
    expect(suite(verifie, { type: 'set-input', value: '0341234568' }).step).toBe('idle');
    expect(suite(verifie, { type: 'set-input', value: '034 12 345 67' }).step).toBe('verified');
  });

  it('R-C16 — le module n’offre aucun état « bloquant »', () => {
    const noms = Object.keys(flow);
    expect(noms.some((n) => /pay|paie|block|bloqu/i.test(n))).toBe(false);
  });
});

describe('F0.16 — microcopie', () => {
  it('les deux langues ont les mêmes clés, aucune vide', () => {
    expect(Object.keys(PHONE_LABELS.mg).sort()).toEqual(Object.keys(PHONE_LABELS.fr).sort());
    for (const l of ['fr', 'mg'] as const) {
      for (const v of Object.values(PHONE_LABELS[l])) expect(v.trim()).not.toBe('');
    }
  });
});
