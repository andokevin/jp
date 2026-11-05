/** V2-9 — le parrainage côté écran, sans React Native. */
import { describe, expect, it } from 'vitest';
import type { referral } from '@jp/contracts';

import { LIBELLES_PARRAINAGE } from './libelles.js';
import {
  bonsTries,
  codeLisible,
  codeSaisi,
  dateLongue,
  messageInvitation,
  peutSaisirCode,
} from './vue.js';

const fr = LIBELLES_PARRAINAGE.fr;

const resume: referral.ReferralSummary = {
  codes: { acheteuse: 'JPAB23CD', boutique: null },
  filleules: { acheteuse: { pending: 1, validated: 0 }, boutique: { pending: 0, validated: 0 } },
  vouchers: [],
  commissionReducedUntil: null,
  invitee: [],
  rules: {
    discountPercent: 10,
    discountMaxAriary: 10_000,
    voucherAriary: 5_000,
    voucherDays: 90,
    voucherMinOrderAriary: 10_000,
    commissionDays: 30,
  },
  discountAvailable: false,
};

describe('le code', () => {
  it('se lit en trois morceaux', () => {
    expect(codeLisible('JPAB23CD')).toBe('JP AB2 3CD');
  });

  it('la saisie : minuscules, espaces, tirets acceptés ; le reste refusé localement', () => {
    expect(codeSaisi('jp ab2 3cd')).toBe('JPAB23CD');
    expect(codeSaisi('JP-AB2-3CD')).toBe('JPAB23CD');
    expect(codeSaisi('JPAB0CDE')).toBeNull();
    expect(codeSaisi('')).toBeNull();
  });
});

describe('le partage', () => {
  it('le message de l’amie porte le code et le pourcentage', () => {
    const m = messageInvitation(fr, 'acheteuse', resume);
    expect(m).toContain('JPAB23CD');
    expect(m).toContain('10 %');
  });

  it('sans boutique : rien à partager côté boutique', () => {
    expect(messageInvitation(fr, 'boutique', resume)).toBeNull();
    expect(
      messageInvitation(fr, 'boutique', {
        ...resume,
        codes: { ...resume.codes, boutique: 'JPXY45ZW' },
      }),
    ).toContain('JPXY45ZW');
  });
});

describe('« J’ai un code »', () => {
  it('visible tant qu’un parrainage reste à prendre', () => {
    expect(peutSaisirCode(resume)).toBe(true);
    const invitee = {
      ...resume,
      invitee: [{ type: 'acheteuse' as const, status: 'pending' as const }],
    };
    expect(peutSaisirCode(invitee)).toBe(false);
    expect(peutSaisirCode({ ...invitee, codes: { ...resume.codes, boutique: 'JPXY45ZW' } })).toBe(
      true,
    );
  });
});

describe('les bons', () => {
  it('les vivants d’abord', () => {
    const b = (status: referral.VoucherStatus) => ({
      id: status,
      amountAriary: 5_000,
      expiresAt: '2027-02-03T10:00:00Z',
      status,
    });
    expect(
      bonsTries([b('expire'), b('utilise'), b('disponible'), b('reserve')]).map((x) => x.id),
    ).toEqual(['disponible', 'reserve', 'utilise', 'expire']);
  });

  it('la date, à l’heure de Madagascar', () => {
    expect(dateLongue(fr, '2027-02-03T22:00:00Z')).toBe('4 févr. 2027');
  });
});

describe('les deux langues', () => {
  it('mêmes clés en malgache', () => {
    expect(Object.keys(LIBELLES_PARRAINAGE.mg).sort()).toEqual(Object.keys(fr).sort());
    expect(LIBELLES_PARRAINAGE.mg.mois).toHaveLength(12);
  });
});
