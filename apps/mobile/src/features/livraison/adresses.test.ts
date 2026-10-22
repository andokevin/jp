/** F3.3 — le formulaire et le carnet, logique pure (design §1, §2) */
import { describe, expect, it } from 'vitest';
import type { address } from '@jp/contracts';

import {
  corpsCreation,
  corpsModification,
  fautesDe,
  formulaireDe,
  ligneCompte,
  nomAffiche,
  peutAjouter,
} from './adresses-vue.js';
import { LIBELLES_ADRESSES } from './libelles.js';

const fr = LIBELLES_ADRESSES.fr;
const EXISTANTE: address.Address = {
  id: '01920000-0000-7000-8000-000000000001',
  label: 'Maison',
  neighborhood: 'Analamahitsy',
  landmarks: 'Portail bleu',
  recipientPhone: '0341234567',
  createdAt: '2026-09-30T08:00:00.000Z',
};

describe('F3.3 — le formulaire', () => {
  it('un formulaire neuf est fautif tant que le quartier manque', () => {
    expect(fautesDe(formulaireDe())).toEqual(['neighborhood']);
  });

  it('« Maison » part en français, les facultatifs vides ne partent pas', () => {
    const f = { ...formulaireDe(), neighborhood: ' Ivandry ' };
    expect(corpsCreation(f)).toEqual({ label: 'Maison', neighborhood: 'Ivandry' });
    expect(nomAffiche('Maison', LIBELLES_ADRESSES.mg)).toBe('Trano');
  });

  it('« Autre » exige un nom libre', () => {
    const f = { ...formulaireDe(), puce: 'autre' as const, neighborhood: 'Ivandry' };
    expect(fautesDe(f)).toEqual(['label']);
    expect(corpsCreation({ ...f, label: 'Chez maman' }).label).toBe('Chez maman');
  });

  it('modifier : rien n’a changé → rien à envoyer, le numéro regroupé compris', () => {
    const f = formulaireDe(EXISTANTE);
    expect(f.recipientPhone).toBe('034 12 345 67');
    expect(corpsModification(EXISTANTE, f)).toBeNull();
  });

  it('modifier : seuls les champs changés ; un facultatif vidé part en null', () => {
    const f = { ...formulaireDe(EXISTANTE), neighborhood: 'Ivandry', landmarks: '  ' };
    expect(corpsModification(EXISTANTE, f)).toEqual({ neighborhood: 'Ivandry', landmarks: null });
  });
});

describe('F3.3 — le carnet', () => {
  it('le compteur, et le carnet plein à dix', () => {
    expect(ligneCompte(3, 10, fr)).toBe('3 adresses sur 10');
    expect(ligneCompte(1, 10, fr)).toBe('1 adresse sur 10');
    expect(ligneCompte(10, 10, fr)).toMatch(/^10 adresses sur 10 — /);
    expect(peutAjouter(9, 10)).toBe(true);
    expect(peutAjouter(10, 10)).toBe(false);
  });
});
