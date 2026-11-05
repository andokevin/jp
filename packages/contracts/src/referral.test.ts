/** V2-9 — le contrat du parrainage : un code qui se dicte, des règles réglables. */
import { describe, expect, it } from 'vitest';
import { definition, validate } from './exploitation.js';
import {
  ALPHABET_PARRAINAGE,
  CODE_PARRAINAGE,
  normaliserCode,
  ReferralJoinSchema,
  VoucherSchema,
  PATHS,
} from './referral.js';

describe('le code de parrainage', () => {
  it('JP + six caractères, sans 0/O ni 1/I/L', () => {
    expect(CODE_PARRAINAGE.test('JPAB23CD')).toBe(true);
    expect(CODE_PARRAINAGE.test('JPAB0CDE')).toBe(false);
    expect(CODE_PARRAINAGE.test('JPABICDE')).toBe(false);
    expect(CODE_PARRAINAGE.test('JPABLCDE')).toBe(false);
    expect(CODE_PARRAINAGE.test('JPABCDE')).toBe(false);
    for (const c of ALPHABET_PARRAINAGE)
      expect(CODE_PARRAINAGE.test(`JP${c.repeat(6)}`)).toBe(true);
  });

  it('ce que tape l’invitée : minuscules, espaces et tirets acceptés', () => {
    expect(normaliserCode(' jp-ab23 cd ')).toBe('JPAB23CD');
    expect(ReferralJoinSchema.parse({ code: 'jp ab23-cd' })).toEqual({ code: 'JPAB23CD' });
    expect(ReferralJoinSchema.safeParse({ code: 'JPAB0CDE' }).success).toBe(false);
    expect(ReferralJoinSchema.safeParse({ code: 'JPAB23CD', marraine: 'x' }).success).toBe(false);
  });

  it('un bon : montant positif, statut connu', () => {
    const b = {
      id: crypto.randomUUID(),
      amountAriary: 5_000,
      expiresAt: '2027-02-03T10:00:00Z',
      status: 'disponible',
    };
    expect(VoucherSchema.safeParse(b).success).toBe(true);
    expect(VoucherSchema.safeParse({ ...b, amountAriary: 0 }).success).toBe(false);
    expect(VoucherSchema.safeParse({ ...b, status: 'perdu' }).success).toBe(false);
  });

  it('les chemins', () => {
    expect(PATHS).toEqual({ parrainage: '/moi/parrainage', filleul: '/moi/parrainage/filleul' });
  });
});

describe('les règles (décision du 2026-11-05) sont des paramètres', () => {
  it('10 % plafonnés à 10 000 Ar ; bon de 5 000 Ar, 90 j ; commission moitié, 30 j', () => {
    expect(definition('parrainage_remise_pour_cent')?.default).toBe('10');
    expect(definition('parrainage_remise_max_ar')?.default).toBe('10000');
    expect(definition('parrainage_bon_ar')?.default).toBe('5000');
    expect(definition('parrainage_bon_jours')?.default).toBe('90');
    expect(definition('parrainage_commission_jours')?.default).toBe('30');
    expect(definition('parrainage_commission_facteur')?.default).toBe('500');
  });

  it('une remise au-delà de 100 % ou un facteur au-delà de 1000 ‰ est refusé', () => {
    expect(validate('parrainage_remise_pour_cent', '101')).not.toBeNull();
    expect(validate('parrainage_commission_facteur', '1001')).not.toBeNull();
    expect(validate('parrainage_remise_pour_cent', '15')).toBeNull();
  });
});
