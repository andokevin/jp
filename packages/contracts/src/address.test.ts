/** F3.3 — le carnet d'adresses : les bornes, le numéro, le formulaire (spec RD-1) */
import { describe, expect, it } from 'vitest';

import {
  AddressInputSchema,
  AddressPatchSchema,
  champsFautifsAdresse,
  grouperTelephone,
} from './address.js';

const base = { label: 'Maison', neighborhood: 'Analamahitsy' };

describe('F3.3 — AddressInputSchema', () => {
  it('normalise le numéro, rogne, et rend des repères vides à null', () => {
    const r = AddressInputSchema.parse({
      label: '  Maison ',
      neighborhood: 'Analamahitsy',
      landmarks: '   ',
      recipientPhone: '+261 34 12 345 67',
    });
    expect(r).toEqual({
      label: 'Maison',
      neighborhood: 'Analamahitsy',
      landmarks: null,
      recipientPhone: '0341234567',
    });
  });

  it.each([
    ['un code postal', { ...base, postalCode: '101' }],
    ['un nom vide', { ...base, label: ' ' }],
    ['un nom de 31 caractères', { ...base, label: 'x'.repeat(31) }],
    ['un quartier d’une lettre', { ...base, neighborhood: 'A' }],
    ['un quartier d’un seul caractère hors BMP (revue)', { ...base, neighborhood: '🏠' }],
    ['des repères de 301 caractères', { ...base, landmarks: 'é'.repeat(301) }],
    ['un numéro fixe', { ...base, recipientPhone: '020 22 123 45' }],
  ])('refuse %s', (_quoi, corps) => {
    expect(AddressInputSchema.safeParse(corps).success).toBe(false);
  });

  it('accepte 300 caractères accentués de repères : on compte des caractères', () => {
    expect(AddressInputSchema.safeParse({ ...base, landmarks: 'é'.repeat(300) }).success).toBe(
      true,
    );
  });
});

describe('F3.3 — AddressPatchSchema', () => {
  it('null efface les repères et le numéro', () => {
    expect(AddressPatchSchema.parse({ landmarks: null, recipientPhone: null })).toEqual({
      landmarks: null,
      recipientPhone: null,
    });
  });

  it('refuse un corps vide et un nom effacé', () => {
    expect(AddressPatchSchema.safeParse({}).success).toBe(false);
    expect(AddressPatchSchema.safeParse({ label: null }).success).toBe(false);
  });
});

describe('F3.3 — le formulaire', () => {
  it('signale les mêmes champs que le serveur refuserait', () => {
    expect(
      champsFautifsAdresse({ label: '', neighborhood: 'A', landmarks: '', recipientPhone: '12' }),
    ).toEqual(['label', 'neighborhood', 'recipientPhone']);
    expect(
      champsFautifsAdresse({
        label: 'Maison',
        neighborhood: 'Ivandry',
        landmarks: '',
        recipientPhone: '',
      }),
    ).toEqual([]);
  });

  it('compte les caractères comme la base (revue)', () => {
    expect(
      champsFautifsAdresse({ label: '🏠', neighborhood: '🏠', landmarks: '', recipientPhone: '' }),
    ).toEqual(['neighborhood']);
  });

  it('groupe le numéro pour la lecture', () => {
    expect(grouperTelephone('0341234567')).toBe('034 12 345 67');
  });
});
