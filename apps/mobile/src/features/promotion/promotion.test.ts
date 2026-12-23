/** V2-10 — les promotions côté écran, sans React Native. */
import { describe, expect, it } from 'vitest';
import type { cart } from '@jp/contracts';

import { LIBELLES_PROMOTION } from './libelles.js';
import {
  demandeConfirmation,
  FORMULAIRE_VIDE,
  huitHeures,
  libelleOffre,
  problemeDe,
  resteAvantLivraisonOfferte,
  saisieDe,
  texteNet,
} from './vue.js';

const fr = LIBELLES_PROMOTION.fr;
const maintenant = new Date('2026-12-10T09:00:00Z'); // 12 h à Antananarivo

describe('l’offre, en mots', () => {
  it('pourcentage, montant par article, livraison offerte avec ou sans minimum', () => {
    expect(libelleOffre(fr, { type: 'percentage', value: 20, minOrderAriary: null })).toBe('−20 %');
    expect(libelleOffre(fr, { type: 'amount', value: 5_000, minOrderAriary: null })).toMatch(
      /^−5.000 Ar par article$/,
    );
    expect(libelleOffre(fr, { type: 'free_shipping', value: 0, minOrderAriary: null })).toBe(
      'Livraison offerte',
    );
    expect(libelleOffre(fr, { type: 'free_shipping', value: 0, minOrderAriary: 30_000 })).toMatch(
      /^Livraison offerte dès 30.000 Ar$/,
    );
  });

  it('R-U10 — le net dit le prix, la commission et ce que la boutique reçoit', () => {
    const t = texteNet(fr, {
      name: 'Robe',
      priceAriary: 50_000,
      newPriceAriary: 40_000,
      commissionAriary: 3_200,
      netAriary: 36_800,
    });
    expect(t).toMatch(
      /Robe : 50.000 Ar → 40.000 Ar, commission 3.200 Ar\. Vous recevez 36.800 Ar\./,
    );
  });
});

describe('la saisie', () => {
  it('« Demain 8 h » à l’heure de Madagascar : 5 h UTC le lendemain', () => {
    expect(huitHeures(maintenant, 1).toISOString()).toBe('2026-12-11T05:00:00.000Z');
    // À 23 h 30 à Antananarivo (20 h 30 UTC), « demain » est bien le lendemain local.
    expect(huitHeures(new Date('2026-12-10T20:30:00Z'), 1).toISOString()).toBe(
      '2026-12-11T05:00:00.000Z',
    );
  });

  it('une remise de 20 % sur 7 jours, tout de suite', () => {
    const s = saisieDe({ ...FORMULAIRE_VIDE, valeur: '20' }, maintenant);
    expect(s).toMatchObject({ type: 'percentage', value: 20, startsAt: null, scope: 'shop' });
    expect(s.endsAt).toBe('2026-12-17T09:00:00.000Z');
    expect(problemeDe(fr, { ...FORMULAIRE_VIDE, valeur: '20' }, maintenant)).toBeNull();
  });

  it('la livraison offerte : valeur 0, minimum facultatif, toute la boutique', () => {
    const s = saisieDe(
      { ...FORMULAIRE_VIDE, type: 'free_shipping', minimum: '30 000', perimetre: 'selection' },
      maintenant,
    );
    expect(s).toMatchObject({ value: 0, minOrderAriary: 30_000, scope: 'shop', articleIds: [] });
    expect(
      saisieDe({ ...FORMULAIRE_VIDE, type: 'free_shipping' }, maintenant).minOrderAriary,
    ).toBeNull();
  });

  it('les problèmes, en mots : trop faible, confirmation, sélection vide', () => {
    expect(problemeDe(fr, { ...FORMULAIRE_VIDE, valeur: '2' }, maintenant)).toBe(
      fr.problemes.valeur_faible,
    );
    const forte = { ...FORMULAIRE_VIDE, valeur: '60' };
    expect(demandeConfirmation(forte)).toBe(true);
    expect(problemeDe(fr, forte, maintenant)).toBe(fr.problemes.confirmation_requise);
    expect(problemeDe(fr, { ...forte, confirmeForte: true }, maintenant)).toBeNull();
    expect(
      problemeDe(fr, { ...FORMULAIRE_VIDE, valeur: '10', perimetre: 'selection' }, maintenant),
    ).toBe(fr.problemes.perimetre_incomplet);
  });
});

describe('le panier — ce qui manque pour la livraison offerte', () => {
  const groupe = (sousTotal: number, offerte: number, des: number | null): cart.CartGroup => ({
    shop: { id: 'b', nom: 'Miora', slug: 'miora', logoUrl: null, verifiee: true },
    lines: [],
    subtotalAriary: sousTotal,
    delivery: {
      status: 'livrable',
      zone: { id: 'centre', name: 'Centre' },
      amountAriary: 3_000,
      transitDays: 1,
    },
    shippingDiscountAriary: offerte,
    freeShippingFromAriary: des,
    tierDiscountAriary: 0,
    tierName: null,
    codeDiscountAriary: 0,
    totalAriary: sousTotal + 3_000 - offerte,
    shippingDelay: null,
    deliveredBy: null,
  });
  it('le reste, ou rien (offerte déjà, ou aucune offre)', () => {
    expect(resteAvantLivraisonOfferte(groupe(25_000, 0, 30_000))).toBe(5_000);
    expect(resteAvantLivraisonOfferte(groupe(35_000, 3_000, 30_000))).toBeNull();
    expect(resteAvantLivraisonOfferte(groupe(25_000, 0, null))).toBeNull();
  });
});

describe('les deux langues', () => {
  it('mêmes clés en malgache', () => {
    expect(Object.keys(LIBELLES_PROMOTION.mg).sort()).toEqual(Object.keys(fr).sort());
    expect(Object.keys(LIBELLES_PROMOTION.mg.problemes).sort()).toEqual(
      Object.keys(fr.problemes).sort(),
    );
  });
});

describe('V2-12 (F7.24) — réservée à un palier', () => {
  it('le palier part avec la saisie ; la livraison offerte reste pour toutes', () => {
    const s = saisieDe({ ...FORMULAIRE_VIDE, valeur: '15', palier: 'p-or' }, maintenant);
    expect(s.minTierId).toBe('p-or');
    expect(saisieDe(FORMULAIRE_VIDE, maintenant).minTierId).toBeNull();
    expect(
      problemeDe(
        fr,
        {
          ...FORMULAIRE_VIDE,
          type: 'free_shipping',
          palier: '0190f0f0-0000-7000-8000-000000000001',
        },
        maintenant,
      ),
    ).toBe(fr.problemes.livraison_pour_toutes);
  });
});
