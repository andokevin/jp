/** F3.2 — le calcul du récapitulatif, pur (docs/specs/F3.1-panier.md, RP-4). */
import { describe, expect, it } from 'vitest';
import { cart } from '@jp/contracts';
import { recapituler, type GroupeBrut } from '../src/modules/commande/panier.js';

const id = () => crypto.randomUUID();

function ligne(prix: number, quantite: number) {
  return {
    reservation: {
      id: id(),
      variantId: id(),
      quantity: quantite,
      status: 'active' as const,
      origin: 'catalogue' as const,
      expiresAt: new Date().toISOString(),
      remainingS: 600,
      position: null,
      suspended: false,
    },
    articleId: id(),
    name: 'Robe',
    thumbUrl: null,
    size: 'M',
    color: '',
    unitPriceAriary: prix,
    originalPriceAriary: null,
  };
}

function groupe(lignes: [number, number][], frais: number | null | 'sans'): GroupeBrut {
  const zone = { id: id(), name: 'Tana centre' };
  return {
    shop: { id: id(), nom: 'B', slug: 'b', logoUrl: null, verifiee: true },
    lines: lignes.map(([p, q]) => ligne(p, q)),
    delivery:
      frais === 'sans'
        ? { status: 'sansAdresse' }
        : frais === null
          ? { status: 'nonLivrable', zone }
          : { status: 'livrable', zone, amountAriary: frais, transitDays: 1 },
    shippingDelay: null,
    deliveredBy: null,
  };
}

describe('F3.2 — recapituler', () => {
  it('panier vide : zéro partout, total connu, aucun paiement', () => {
    const r = recapituler([], null);
    expect(r).toMatchObject({
      groups: [],
      lineCount: 0,
      subtotalAriary: 0,
      deliveryAriary: 0,
      totalAriary: 0,
      payments: 0,
    });
    expect(cart.CartSchema.parse(r)).toEqual(r);
  });

  it('trois boutiques : frais par boutique et cumulés, une confirmation par boutique', () => {
    const r = recapituler(
      [
        groupe(
          [
            [25_000, 2],
            [8_000, 1],
          ],
          3_000,
        ),
        groupe([[55_000, 1]], 0),
        groupe([[12_500, 3]], 5_000),
      ],
      id(),
    );
    expect(r.groups.map((g) => g.subtotalAriary)).toEqual([58_000, 55_000, 37_500]);
    expect(r.groups.map((g) => g.totalAriary)).toEqual([61_000, 55_000, 42_500]);
    expect(r.groups[0]!.lines.map((l) => l.lineTotalAriary)).toEqual([50_000, 8_000]);
    expect(r).toMatchObject({
      lineCount: 4,
      subtotalAriary: 150_500,
      deliveryAriary: 8_000,
      totalAriary: 158_500,
      payments: 3,
    });
  });

  it('sans adresse, ou une boutique qui ne livre pas : totaux inconnus, sous-total exact', () => {
    for (const frais of ['sans', null] as const) {
      const r = recapituler([groupe([[10_000, 1]], 2_000), groupe([[4_000, 2]], frais)], null);
      expect(r.subtotalAriary).toBe(18_000);
      expect(r.deliveryAriary).toBeNull();
      expect(r.totalAriary).toBeNull();
      expect(r.groups.map((g) => g.totalAriary)).toEqual([12_000, null]);
    }
  });

  it('total = somme des lignes + frais, sur 200 paniers aléatoires', () => {
    const n = (max: number) => Math.floor(Math.random() * max);
    for (let k = 0; k < 200; k++) {
      const brut = Array.from({ length: 1 + n(4) }, () =>
        groupe(
          Array.from({ length: 1 + n(4) }, () => [n(500_000), 1 + n(10)] as [number, number]),
          n(500_001),
        ),
      );
      const r = cart.CartSchema.parse(recapituler(brut, id()));
      const lignes = brut.flatMap((g) => g.lines);
      const attenduLignes = lignes.reduce(
        (s, l) => s + l.unitPriceAriary * l.reservation.quantity,
        0,
      );
      const attenduFrais = brut.reduce(
        (s, g) => s + (g.delivery.status === 'livrable' ? g.delivery.amountAriary : 0),
        0,
      );
      expect(r.subtotalAriary).toBe(attenduLignes);
      expect(r.totalAriary).toBe(attenduLignes + attenduFrais);
      expect(r.groups.reduce((s, g) => s + (g.totalAriary ?? 0), 0)).toBe(r.totalAriary);
    }
  });
});
