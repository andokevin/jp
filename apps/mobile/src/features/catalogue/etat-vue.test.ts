/** F1.7 — les états et la catégorie à l'écran, sans téléphone (design §1 à §3) */
import { describe, expect, it } from 'vitest';
import { category, type article } from '@jp/contracts';

import {
  actionsEtat,
  cheminCategorie,
  etatAffiche,
  explicationEtat,
  groupesDe,
} from './etat-vue.js';
import { LIBELLES_ARTICLE } from './libelles.js';

const fr = LIBELLES_ARTICLE.fr;
const ROBES = '01920000-0000-7000-8000-000000000102';

const fiche = (extra: Partial<article.ArticleOwn> = {}): article.ArticleOwn => ({
  id: '01920000-0000-7000-8000-0000000000a1',
  universeKey: 'mode',
  name: 'Robe wax',
  description: null,
  priceAriary: 45_000,
  status: 'draft',
  categoryId: ROBES,
  brand: null,
  material: null,
  photos: [],
  variants: [],
  soldOut: false,
  publishedAt: null,
  directPurchase: true,
  condition: null,
  measurements: null,
  measured: false,
  publishWarnings: [],
  missingToPublish: [],
  promo: null,
  createdAt: '2026-10-07T08:00:00Z',
  ...extra,
});

describe('F1.7 — design §1, l’état affiché', () => {
  it('« épuisé » se lit sur le disponible d’un article en ligne', () => {
    expect(etatAffiche({ status: 'online', soldOut: true })).toBe('sold_out');
    expect(etatAffiche({ status: 'online', soldOut: false })).toBe('online');
    expect(etatAffiche({ status: 'draft', soldOut: true })).toBe('draft');
    expect(etatAffiche({ status: 'hidden', soldOut: true })).toBe('hidden');
  });
});

describe('F1.7 — design §2, la phrase et les boutons', () => {
  it('un brouillon incomplet dit ce qui manque, complet il est prêt', () => {
    expect(explicationEtat(fr, fiche({ missingToPublish: ['category'] }))).toBe(
      'Pour mettre en ligne, il manque : une catégorie.',
    );
    expect(explicationEtat(fr, fiche())).toBe('Prêt à être mis en ligne.');
    expect(explicationEtat(fr, fiche({ status: 'online', soldOut: true }))).toBe(fr.expEpuise);
  });

  it('un brouillon : « Mettre en ligne » seul, éteint tant qu’il manque quelque chose', () => {
    expect(actionsEtat(fr, fiche({ missingToPublish: ['photo'] }))).toEqual([
      { vers: 'online', libelle: 'Mettre en ligne', principal: true, actif: false },
    ]);
  });

  it('en ligne : masquer ou repasser en brouillon ; masqué : remettre en ligne ou brouillon', () => {
    expect(actionsEtat(fr, fiche({ status: 'online' })).map((a) => a.vers)).toEqual([
      'hidden',
      'draft',
    ]);
    expect(actionsEtat(fr, fiche({ status: 'hidden' })).map((a) => a.vers)).toEqual([
      'online',
      'draft',
    ]);
  });
});

describe('F1.7 — design §3, la catégorie', () => {
  const mode = category.categoriesDe('mode');

  it('les groupes et leurs feuilles, dans l’ordre de la liste', () => {
    const g = groupesDe(mode);
    expect(g.map((x) => x.groupe.fr)).toEqual([
      'Femme',
      'Homme',
      'Enfant',
      'Chaussures',
      'Accessoires',
    ]);
    expect(g[0]!.feuilles[0]!.fr).toBe('Robes');
  });

  it('le chemin dans la langue de l’écran ; rien pour une catégorie inconnue', () => {
    expect(cheminCategorie(mode, ROBES, 'fr')).toBe('Femme · Robes');
    expect(cheminCategorie(mode, ROBES, 'mg')).toBe('Vehivavy · Rôba');
    expect(cheminCategorie(mode, null, 'fr')).toBeNull();
  });
});
