/** V2-10 — le contrat de la promotion boutique : les règles R-U9, R-U12 et F7.8. */
import { describe, expect, it } from 'vitest';
import { PATHS, problemePromotion, prixPromo, PromotionCreateSchema } from './promotion.js';

const maintenant = new Date('2026-12-10T09:00:00Z');
const dans = (h: number) => new Date(maintenant.getTime() + h * 3_600_000).toISOString();
const base = PromotionCreateSchema.parse({
  type: 'percentage',
  value: 20,
  endsAt: dans(48),
  scope: 'shop',
});

describe('prixPromo (R-U9, R-U12)', () => {
  it('jamais un prix nul ni sous 100 Ar', () => {
    expect(prixPromo(50_000, 'percentage', 90)).toBe(5_000);
    expect(prixPromo(500, 'percentage', 90)).toBeNull();
    expect(prixPromo(5_000, 'amount', 5_000)).toBeNull();
  });
});

describe('problemePromotion', () => {
  it('une saisie correcte : aucun problème', () => {
    expect(problemePromotion(base, maintenant)).toBeNull();
  });

  it('valeurs, confirmation, périmètre', () => {
    expect(problemePromotion({ ...base, value: 3 }, maintenant)).toBe('valeur_faible');
    expect(problemePromotion({ ...base, value: 91 }, maintenant)).toBe('valeur_forte');
    expect(problemePromotion({ ...base, value: 51 }, maintenant)).toBe('confirmation_requise');
    expect(
      problemePromotion({ ...base, value: 51, confirmHighDiscount: true }, maintenant),
    ).toBeNull();
    expect(problemePromotion({ ...base, type: 'amount', value: 50 }, maintenant)).toBe(
      'valeur_faible',
    );
    expect(problemePromotion({ ...base, scope: 'category' }, maintenant)).toBe(
      'perimetre_incomplet',
    );
    expect(
      problemePromotion(
        { ...base, type: 'free_shipping', value: 0, scope: 'selection' },
        maintenant,
      ),
    ).toBe('livraison_toute_boutique');
  });

  it('F7.8 — la période : pas dans le passé, 60 jours d’avance, 1 h à 30 jours', () => {
    expect(problemePromotion({ ...base, startsAt: dans(-1) }, maintenant)).toBe('debut_passe');
    expect(
      problemePromotion({ ...base, startsAt: dans(61 * 24), endsAt: dans(62 * 24) }, maintenant),
    ).toBe('debut_trop_loin');
    expect(problemePromotion({ ...base, endsAt: dans(0.5) }, maintenant)).toBe('duree_courte');
    expect(problemePromotion({ ...base, endsAt: dans(31 * 24) }, maintenant)).toBe('duree_longue');
    expect(
      problemePromotion({ ...base, startsAt: dans(24), endsAt: dans(24 + 30 * 24) }, maintenant),
    ).toBeNull();
  });

  it('une clé inconnue casse la lecture ; les chemins', () => {
    expect(PromotionCreateSchema.safeParse({ ...base, audience: 'followers' }).success).toBe(false);
    expect(PATHS.arret('x')).toBe('/boutique/promotions/x/arret');
  });
});

describe('V2-12 (F7.24) — réservée à un palier', () => {
  it('la livraison offerte vaut pour tout le monde', () => {
    expect(
      problemePromotion(
        { ...base, type: 'free_shipping', value: 0, minTierId: crypto.randomUUID() },
        maintenant,
      ),
    ).toBe('livraison_pour_toutes');
    expect(problemePromotion({ ...base, minTierId: crypto.randomUUID() }, maintenant)).toBeNull();
  });
});
