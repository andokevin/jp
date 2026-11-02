/** Lot P — le contrat du second prestataire. */
import { describe, expect, it } from 'vitest';

import { numeroMvola, PaymentStartSchema, PaymentViewSchema } from './payment.js';

describe('numeroMvola', () => {
  it('034 et 038, avec espaces ou indicatif ; autre chose : null', () => {
    expect(numeroMvola('034 12 345 67')).toBe('0341234567');
    expect(numeroMvola('+261 38 12 345 67')).toBe('0381234567');
    expect(numeroMvola('261341234567')).toBe('0341234567');
    // Orange (032) et Airtel (033) ne sont pas MVola.
    expect(numeroMvola('0321234567')).toBeNull();
    expect(numeroMvola('0331234567')).toBeNull();
    expect(numeroMvola('034123')).toBeNull();
  });
});

describe('PaymentStartSchema', () => {
  it('sans corps : Papi, comme avant le lot P', () => {
    expect(PaymentStartSchema.parse({})).toEqual({ provider: 'papi' });
  });

  it('C4M exige un numéro MVola', () => {
    expect(PaymentStartSchema.safeParse({ provider: 'c4m' }).success).toBe(false);
    expect(PaymentStartSchema.safeParse({ provider: 'c4m', phone: '0321234567' }).success).toBe(
      false,
    );
    expect(PaymentStartSchema.safeParse({ provider: 'c4m', phone: '034 12 345 67' }).success).toBe(
      true,
    );
    expect(PaymentStartSchema.safeParse({ provider: 'autre' }).success).toBe(false);
  });
});

describe('PaymentViewSchema', () => {
  it('une vue d’avant le lot P reste lisible : prestataire et action à null', () => {
    const v = PaymentViewSchema.parse({
      paymentId: '00000000-0000-4000-8000-000000000001',
      status: 'awaiting_operator',
      orderStatus: 'awaiting_payment',
      amountAriary: 25_000,
      paymentUrl: 'https://papi.test/p',
      expiresAt: null,
      method: null,
      message: null,
    });
    expect(v.provider).toBeNull();
    expect(v.nextAction).toBeNull();
  });
});
