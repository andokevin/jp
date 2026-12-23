/** V2-11 — la fidélité côté écran, sans React Native. */
import { describe, expect, it } from 'vitest';
import type { loyalty } from '@jp/contracts';

import { LIBELLES_FIDELITE } from './libelles.js';
import {
  dateCourte,
  montantCode,
  problemeDe,
  texteOffre,
  texteProgression,
  versEnvoi,
  versSaisie,
} from './vue.js';

const fr = LIBELLES_FIDELITE.fr;
const base: loyalty.MyTier = {
  visible: true,
  tier: { name: 'Bronze', rankOrder: 1 },
  next: { name: 'Argent', orders: 1, amountAriary: 40_000 },
  keptUntil: '2027-11-05T10:00:00Z',
  amountAriary: 60_000,
  orders: 2,
  offers: [],
  codes: [],
};

describe('F7.19 — la progression', () => {
  it('« Encore 1 commande(s) ou 40 000 Ar pour devenir Argent »', () => {
    expect(texteProgression(fr, base)).toMatch(
      /^Encore 1 commande\(s\) ou 40.000 Ar pour devenir Argent$/,
    );
  });

  it('un seul critère ; aucun palier encore ; rien à montrer', () => {
    expect(
      texteProgression(fr, { ...base, next: { name: 'VIP', orders: 2, amountAriary: null } }),
    ).toBe('Encore 2 commande(s) pour devenir VIP');
    expect(
      texteProgression(fr, {
        ...base,
        tier: null,
        next: { name: 'Bronze', orders: 1, amountAriary: null },
      }),
    ).toBe('Dès 1 commande confirmée, vous serez cliente Bronze');
    expect(texteProgression(fr, { ...base, visible: false })).toBeNull();
    expect(texteProgression(fr, { ...base, next: null })).toBeNull();
  });

  it('la date, à l’heure de Madagascar', () => {
    expect(dateCourte(fr, '2027-02-03T22:00:00Z')).toBe('4 févr. 2027');
  });
});

describe('F7.6 — la saisie des paliers', () => {
  const t: loyalty.Tier = {
    id: 'x',
    name: 'Or',
    rankOrder: 3,
    amountThreshold: 300_000,
    ordersThreshold: 6,
  };
  it('aller-retour : chaînes à l’écran, entiers à l’envoi', () => {
    expect(versSaisie(t)).toEqual({ name: 'Or', commandes: '6', montant: '300000' });
    expect(versEnvoi(true, [{ name: ' Or ', commandes: '6', montant: '300 000' }])).toEqual({
      enabled: true,
      tiers: [{ name: 'Or', ordersThreshold: 6, amountThreshold: 300_000 }],
    });
  });

  it('les problèmes, en mots : nom vide, seuil vide, ordre', () => {
    const p = (tiers: { name: string; commandes: string; montant: string }[]) =>
      problemeDe(fr, versEnvoi(true, tiers));
    expect(
      p([
        { name: '', commandes: '1', montant: '0' },
        { name: 'B', commandes: '3', montant: '0' },
      ]),
    ).toBe(fr.nomVide);
    expect(
      p([
        { name: 'A', commandes: '0', montant: '0' },
        { name: 'B', commandes: '3', montant: '0' },
      ]),
    ).toBe(fr.problemes.seuil_vide);
    expect(
      p([
        { name: 'A', commandes: '3', montant: '0' },
        { name: 'B', commandes: '2', montant: '0' },
      ]),
    ).toBe(fr.problemes.ordre);
    expect(
      p([
        { name: 'A', commandes: '1', montant: '0' },
        { name: 'B', commandes: '3', montant: '100000' },
      ]),
    ).toBeNull();
  });
});

describe('les deux langues', () => {
  it('mêmes clés en malgache', () => {
    expect(Object.keys(LIBELLES_FIDELITE.mg).sort()).toEqual(Object.keys(fr).sort());
  });
});

describe('V2-12 — offres de palier et codes', () => {
  it('« Votre offre clientes Or : −15 % » ; grisée : « Réservée aux clientes VIP »', () => {
    const o = {
      type: 'percentage' as const,
      value: 15,
      scope: 'shop' as const,
      tierName: 'Or',
      tierRank: 3,
      eligible: true,
      endsAt: '2027-01-12T10:00:00Z',
    };
    expect(texteOffre(fr, o)).toBe('Votre offre clientes Or : −15 %');
    expect(texteOffre(fr, { ...o, eligible: false, tierName: 'VIP' })).toBe(
      'Réservée aux clientes VIP : −15 %',
    );
    expect(texteOffre(fr, { ...o, type: 'amount', value: 5_000 })).toMatch(
      /^Votre offre clientes Or : −5.000 Ar par article$/,
    );
  });

  it('le montant d’un code : entre 500 et 200 000 Ar', () => {
    expect(montantCode('5 000')).toBe(5_000);
    expect(montantCode('400')).toBeNull();
    expect(montantCode('250000')).toBeNull();
    expect(montantCode('abc')).toBeNull();
  });
});
