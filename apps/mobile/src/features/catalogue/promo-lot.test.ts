/** V2-2 — la feuille « Promotion » (F1.9) et la file de complétion du lot (F1.3), sans écran. */
import { describe, expect, it } from 'vitest';
import type { article } from '@jp/contracts';

import { LIBELLES_ARTICLE } from './libelles.js';
import {
  grilleLot,
  patchLot,
  prochaineFiche,
  progression,
  saisieDepart,
  saisieValide,
} from './lot-vue.js';
import { dateCourte, dureeProche, finDans, lirePromo, prixReference } from './promo-vue.js';

const fiche = (extra: Partial<article.ArticleOwn> = {}): article.ArticleOwn => ({
  id: '01920000-0000-7000-8000-0000000000a1',
  universeKey: 'mode',
  name: 'Article du 4 nov. 10:00 · 1',
  description: null,
  priceAriary: 15_000,
  status: 'draft',
  categoryId: null,
  brand: null,
  material: null,
  photos: [],
  variants: [{ id: 'v1', size: 'taille_unique', color: '', stock: 1, reserved: 0, soldOut: false }],
  soldOut: false,
  publishedAt: null,
  directPurchase: true,
  condition: null,
  measurements: null,
  measured: false,
  publishWarnings: [],
  missingToPublish: ['category'],
  promo: null,
  createdAt: '2026-11-04T08:00:00Z',
  ...extra,
});

describe('promo-vue', () => {
  it('la référence est le prix barré pendant une promotion, le prix sinon', () => {
    expect(prixReference(fiche())).toBe(15_000);
    expect(
      prixReference(
        fiche({
          priceAriary: 12_000,
          promo: { originalPriceAriary: 15_000, endsAt: '2026-11-10T00:00:00Z', percent: 20 },
        }),
      ),
    ).toBe(15_000);
  });

  it('lit la remise pendant la frappe, avec la règle du contrat', () => {
    expect(lirePromo('', 45_000)).toEqual({ prix: null, probleme: null, remise: 0 });
    expect(lirePromo('36 000', 45_000)).toEqual({ prix: 36_000, probleme: null, remise: 20 });
    expect(lirePromo('44 000', 45_000).probleme).toBe('remise_faible');
    expect(lirePromo('45 000', 45_000).probleme).toBe('pas_moins_cher');
  });

  it('la fin et la durée la plus proche', () => {
    const t0 = new Date('2026-11-04T10:00:00Z');
    expect(finDans(7, t0)).toBe('2026-11-11T10:00:00.000Z');
    expect(dureeProche(null, t0)).toBe(7);
    expect(dureeProche('2026-11-07T00:00:00Z', t0)).toBe(3);
    expect(dureeProche('2026-12-01T10:00:00Z', t0)).toBe(30);
  });

  it('« 12 nov. »', () => {
    expect(dateCourte('2026-11-12T12:00:00Z', LIBELLES_ARTICLE.fr.mois)).toBe('12 nov.');
  });
});

describe('lot-vue', () => {
  it('la première fiche part de sa propre saisie ; la suivante reprend la précédente', () => {
    const a = saisieDepart(fiche(), null);
    expect(a).toEqual({
      nom: 'Article du 4 nov. 10:00 · 1',
      prix: '15 000',
      categorie: null,
      condition: null,
      taille: '',
    });
    const remplie = { ...a, nom: 'Robe wax', prix: '25 000', categorie: 'c1', taille: 'M' };
    const b = saisieDepart(fiche({ id: 'b', name: 'Article · 2' }), remplie);
    expect(b).toMatchObject({ nom: 'Article · 2', prix: '25 000', categorie: 'c1', taille: 'M' });
  });

  it('le PATCH ne porte que ce qui change ; rien : null', () => {
    const f = fiche();
    expect(patchLot(saisieDepart(f, null), f)).toBeNull();
    expect(
      patchLot({ ...saisieDepart(f, null), nom: 'Robe', prix: '20 000', condition: 'good' }, f),
    ).toEqual({ name: 'Robe', priceAriary: 20_000, condition: 'good' });
  });

  it('la grille : une case à la taille voulue, la quantité gardée ; sans changement, rien', () => {
    const f = fiche();
    expect(grilleLot(saisieDepart(f, null), f)).toBeNull();
    expect(grilleLot({ ...saisieDepart(f, null), taille: 'm' }, f)).toEqual({
      variants: [{ size: 'M', color: '', quantity: 1 }],
    });
  });

  it('valide, progression, prochaine fiche en bouclant', () => {
    expect(
      saisieValide({ nom: ' ', prix: '1 000', categorie: null, condition: null, taille: '' }),
    ).toBe(false);
    expect(
      saisieValide({ nom: 'Robe', prix: '', categorie: null, condition: null, taille: '' }),
    ).toBe(false);
    const ids = ['a', 'b', 'c'];
    expect(progression(ids, new Set(['b']))).toEqual({ faites: 1, total: 3 });
    expect(prochaineFiche(ids, new Set(['b']), 0)).toBe(2);
    expect(prochaineFiche(ids, new Set(['a', 'c']), 2)).toBe(1);
    expect(prochaineFiche(ids, new Set(ids), 0)).toBeNull();
  });
});
