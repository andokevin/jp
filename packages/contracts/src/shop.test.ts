import { describe, expect, it } from 'vitest';
import {
  SHOP_VERIFICATION_STATUSES,
  ShopSummarySchema,
  toShopSummary,
  type ShopRow,
} from './shop.js';

const ligne = (verificationStatus: ShopRow['verificationStatus']): ShopRow => ({
  id: '0192f0c4-7b1a-7c3e-9a2b-1f2e3d4c5b6a',
  name: 'Rasoa Mode',
  slug: 'rasoa-mode',
  logoUrl: null,
  verificationStatus,
});

describe('F0.7 — le résumé de boutique', () => {
  it('le badge ne vaut vrai que pour une boutique vérifiée (D1)', () => {
    const badges = Object.fromEntries(
      SHOP_VERIFICATION_STATUSES.map((s) => [s, toShopSummary(ligne(s)).verifiee]),
    );
    expect(badges).toEqual({ unverified: false, pending: false, verified: true, rejected: false });
  });

  it('la projection produit un résumé valide', () => {
    expect(ShopSummarySchema.safeParse(toShopSummary(ligne('pending'))).success).toBe(true);
  });

  it('le statut brut ne sort pas : une réponse qui le porte est REJETÉE (invariant 2)', () => {
    // Sans `.strict()`, Zod retirerait la clé en silence et ce test passerait
    // sur une réponse qui fuit « cette boutique a été refusée ».
    const fuite = { ...toShopSummary(ligne('rejected')), verification_status: 'rejected' };
    expect(ShopSummarySchema.safeParse(fuite).success).toBe(false);
  });

  it('un résumé sans `verifiee` est rejeté (invariant 3)', () => {
    const { verifiee: _absent, ...sansBadge } = toShopSummary(ligne('verified'));
    expect(ShopSummarySchema.safeParse(sansBadge).success).toBe(false);
  });
});
