/** F1.19 — « Mes ventes » (RC-4, design §4) */
import { describe, expect, it } from 'vitest';
import { dashboard } from '@jp/contracts';

import { LIBELLES_ARTICLE } from './libelles.js';
import { lignesVentes, pourcent } from './ventes-vue.js';

const fr = LIBELLES_ARTICLE.fr;

describe('F1.19 — mes ventes', () => {
  it('la part hors direct en pourcentage entier ; sans vente, la phrase', () => {
    expect(pourcent(700)).toBe(70);
    expect(pourcent(333)).toBe(33);
    const origines = [...dashboard.completerOrigines([])];
    expect(
      lignesVentes(fr, {
        periodeJours: 30,
        origines,
        total: { orders: 0, revenueAriary: 0 },
        partHorsDirectPourMille: null,
      }).titre,
    ).toBe('Aucune vente sur les 30 derniers jours.');
  });

  it('une ligne par origine, « — » à zéro, le total', () => {
    const v = lignesVentes(fr, {
      periodeJours: 30,
      origines: [
        ...dashboard.completerOrigines([
          { origin: 'direct', orders: 3, revenueAriary: 90_000 },
          { origin: 'catalogue', orders: 5, revenueAriary: 210_000 },
        ]),
      ],
      total: { orders: 8, revenueAriary: 300_000 },
      partHorsDirectPourMille: 700,
    });
    expect(v.titre).toBe('Hors direct : 70 %');
    expect(v.lignes[0]).toMatchObject({ libelle: 'Direct', commandes: '3 commandes' });
    expect(v.lignes[0]?.chiffre).toMatch(/^90\s?000 Ar$/);
    expect(v.lignes[2]).toEqual({
      libelle: 'Clip',
      commandes: '—',
      chiffre: '',
      lu: 'Clip : aucune commande',
    });
    expect(v.total.commandes).toBe('8 commandes');
  });

  it('revue — « 1 commande » au singulier', () => {
    const v = lignesVentes(fr, {
      periodeJours: 30,
      origines: [
        ...dashboard.completerOrigines([{ origin: 'clip', orders: 1, revenueAriary: 5_000 }]),
      ],
      total: { orders: 1, revenueAriary: 5_000 },
      partHorsDirectPourMille: 1000,
    });
    expect(v.lignes[2]?.commandes).toBe('1 commande');
  });
});
