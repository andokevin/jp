/** F1.15 — le bas de fiche, le délai, la reprise, et la feuille sans direct (RA-1). */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { basDeFiche, lireReprise } from './fiche.js';
import { LIBELLES_ACHAT, texteDelai } from './libelles.js';

const ouverte = {
  buyable: true,
  listed: true,
  soldOut: false,
  salesOpen: true,
  directPurchase: true,
  paymentOpen: true,
};

describe('F1.15 — le bas de fiche (design §1)', () => {
  it('le bouton, ou le motif qui le remplace', () => {
    expect(basDeFiche(ouverte)).toBe('bouton');
    expect(basDeFiche({ ...ouverte, paymentOpen: false })).toBe('encaissement');
    expect(basDeFiche({ ...ouverte, directPurchase: false, buyable: false })).toBe('direct');
  });

  it('épuisé, masqué, gelé : rien de plus que ce que la fiche dit déjà', () => {
    expect(basDeFiche({ ...ouverte, soldOut: true, buyable: false })).toBe('rien');
    expect(basDeFiche({ ...ouverte, listed: false, buyable: false })).toBe('rien');
    expect(basDeFiche({ ...ouverte, buyable: false })).toBe('rien');
    // Revue — gelée ET coupée : pas « s'achète pendant les directs ».
    expect(
      basDeFiche({ ...ouverte, salesOpen: false, directPurchase: false, buyable: false }),
    ).toBe('rien');
  });
});

describe('F1.15 — RA-7, F5.9 — le délai', () => {
  it('mesuré (sur combien), déclaré (dit comme tel), « pas encore connu » sans valeur', () => {
    const fr = LIBELLES_ACHAT.fr;
    expect(texteDelai(fr, { hours: 50, days: 3, source: 'measured', sample: 12 })).toBe(
      'Expédié en 3 jours en moyenne, sur ses 12 dernières expéditions',
    );
    expect(texteDelai(fr, { hours: 24, days: 1, source: 'declared', sample: 0 })).toBe(
      'Expédié en 1 jour (annoncé par la boutique)',
    );
    expect(texteDelai(fr, null)).toBe('Délai d’expédition pas encore connu');
  });
});

describe('F1.15 — D4, la reprise après inscription', () => {
  it('lue des paramètres de retour ; rien sans quantité valable', () => {
    expect(lireReprise({ variante: 'v1', quantite: '2' })).toEqual({
      variantId: 'v1',
      quantite: 2,
    });
    expect(lireReprise({ quantite: '1' })).toEqual({ variantId: null, quantite: 1 });
    expect(lireReprise({ variante: 'v1' })).toBeNull();
    expect(lireReprise({ variante: 'v1', quantite: '0' })).toBeNull();
    expect(lireReprise({ variante: 'v1', quantite: 'abc' })).toBeNull();
  });
});

describe('F1.15 — RA-1 : la feuille ne connaît rien du direct', () => {
  it('aucun import du domaine direct dans la feuille ni dans sa machine à états', () => {
    for (const f of ['./composants/FeuilleJePrends.tsx', './feuille.ts']) {
      const source = readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8');
      expect(source, f).not.toMatch(/from '[^']*\/direct\//);
      expect(source, f).not.toMatch(/liveStream|LiveStream/);
    }
  });
});
