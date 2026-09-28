/** F0.16 — le numéro, écrit d'une seule façon (spec D1) */
import { describe, expect, it } from 'vitest';

import { normaliserTelephone, PhoneInputSchema, versE164 } from './phone.js';

describe('F0.16 — normaliserTelephone', () => {
  it.each([
    ['034 12 345 67', '0341234567'],
    ['0341234567', '0341234567'],
    ['+261 34 12 345 67', '0341234567'],
    ['261341234567', '0341234567'],
    ['00261 32-12.345.67', '0321234567'],
    ['(033) 12 345 67', '0331234567'],
    ['341234567', '0341234567'],
  ])('%s → %s', (saisie, attendu) => {
    expect(normaliserTelephone(saisie)).toBe(attendu);
  });

  it.each([['0201234567'], ['034123456'], ['03412345678'], ['abc'], [''], ['+33612345678']])(
    'refuse %s',
    (saisie) => {
      expect(normaliserTelephone(saisie)).toBeNull();
    },
  );

  it('le format international n’est fabriqué que pour le SMS', () => {
    expect(versE164('0341234567')).toBe('+261341234567');
  });

  it('le schéma rend le numéro normalisé', () => {
    expect(PhoneInputSchema.parse({ phone: '+261 34 12 345 67' })).toEqual({ phone: '0341234567' });
    expect(PhoneInputSchema.safeParse({ phone: '01 23' }).success).toBe(false);
  });
});
