/** Lot R — le contrat des retraits. */
import { describe, expect, it } from 'vitest';

import { definition, validate } from './exploitation.js';
import { masquerNumero, WithdrawalCreateSchema, WithdrawalListSchema } from './payment.js';

describe('masquerNumero', () => {
  it('trois premiers chiffres et deux derniers, quel que soit le format reçu', () => {
    expect(masquerNumero('+261341234567')).toBe('034 •• ••• 67');
    expect(masquerNumero('0341234567')).toBe('034 •• ••• 67');
    expect(masquerNumero('034 12 345 67')).toBe('034 •• ••• 67');
  });

  it('un numéro trop court ne se révèle pas', () => {
    expect(masquerNumero('1234')).toBe('•••');
  });
});

describe('WithdrawalCreateSchema', () => {
  it('un entier d’ariary positif, rien d’autre', () => {
    expect(WithdrawalCreateSchema.safeParse({ amountAriary: 5000 }).success).toBe(true);
    expect(WithdrawalCreateSchema.safeParse({ amountAriary: 0 }).success).toBe(false);
    expect(WithdrawalCreateSchema.safeParse({ amountAriary: 12.5 }).success).toBe(false);
    // La destination ne se choisit pas : c'est le numéro vérifié (DP-16).
    expect(
      WithdrawalCreateSchema.safeParse({ amountAriary: 5000, msisdn: '0340000000' }).success,
    ).toBe(false);
  });
});

describe('les paramètres des retraits', () => {
  it('5 000 Ar et 48 h par défaut, bornés', () => {
    expect(definition('retrait_minimum_ar')?.default).toBe('5000');
    expect(definition('retrait_delai_h')?.default).toBe('48');
    expect(validate('retrait_minimum_ar', '0')).not.toBeNull();
    expect(validate('retrait_delai_h', '500')).not.toBeNull();
  });

  it('une liste vide est valide', () => {
    expect(
      WithdrawalListSchema.safeParse({
        rules: { minimumAriary: 5000, delayHours: 48, allowed: false, destination: null },
        pending: null,
        items: [],
      }).success,
    ).toBe(true);
  });
});
