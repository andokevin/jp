/** F1.11 — le contrat de la vitrine (RV-1, RV-7, RV-8, D6) */
import { describe, expect, it } from 'vitest';

import {
  delaiEnJours,
  PATHS,
  ShopDescriptionSchema,
  StorefrontTileSchema,
  SHOP_DESCRIPTION_MAX,
} from './storefront.js';

describe('F1.11 — contrat de la vitrine', () => {
  it('D6 — le délai en jours : arrondi au-dessus, jamais 0', () => {
    expect(delaiEnJours(0)).toBe(1);
    expect(delaiEnJours(24)).toBe(1);
    expect(delaiEnJours(25)).toBe(2);
    expect(delaiEnJours(49)).toBe(3);
  });

  it('RV-8 — une vignette ne porte jamais la taille « detail »', () => {
    const t = {
      id: '0192f0a0-0000-7000-8000-000000000001',
      name: 'Robe',
      priceAriary: 50_000,
      soldOut: false,
      measured: false,
    };
    const u = 'https://m.jp.mg/x.webp';
    expect(
      StorefrontTileSchema.safeParse({ ...t, cover: { thumb: u, list: u, detail: u } }).success,
    ).toBe(false);
    expect(StorefrontTileSchema.safeParse({ ...t, cover: { thumb: u, list: u } }).success).toBe(
      true,
    );
  });

  it('D3 — la description : 500 caractères au plus, rognée, effaçable', () => {
    expect(ShopDescriptionSchema.parse({ description: '  Robes  ' }).description).toBe('Robes');
    expect(ShopDescriptionSchema.parse({ description: null }).description).toBeNull();
    expect(
      ShopDescriptionSchema.safeParse({ description: 'a'.repeat(SHOP_DESCRIPTION_MAX + 1) })
        .success,
    ).toBe(false);
  });

  it('RV-3 — slug ou identifiant, encodé dans le chemin', () => {
    expect(PATHS.storefront('miora-boutique')).toBe('/boutiques/miora-boutique/vitrine');
    expect(PATHS.reviews('a/b')).toBe('/boutiques/a%2Fb/avis');
  });
});
