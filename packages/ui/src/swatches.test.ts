/**
 * F0.5 — les échantillons de couleur, vérifiés par calcul et non par relecture
 */
import { describe, expect, it } from 'vitest';
import { COLORS, contrast } from './tokens.js';
import { SWATCHES, SWATCH_RING, swatchCheckColor } from './swatches.js';

describe('F0.5 — SWATCHES', () => {
  it('la coche prend la couleur qui contraste le mieux, et elle se voit (≥ 3:1)', () => {
    for (const [nom, s] of Object.entries(SWATCHES)) {
      const blanc = contrast(s.hex, COLORS.textInverse);
      const sombre = contrast(s.hex, COLORS.text);
      expect(s.check, nom).toBe(blanc >= sombre ? 'light' : 'dark');
      expect(contrast(s.hex, swatchCheckColor(s)), nom).toBeGreaterThanOrEqual(3);
    }
  });

  it('l’anneau rend chaque échantillon visible sur le fond (≥ 3:1)', () => {
    expect(contrast(SWATCH_RING, COLORS.background)).toBeGreaterThanOrEqual(3);
  });

  it('l’anneau n’est pas décoratif : six échantillons disparaîtraient sans lui', () => {
    const invisibles = Object.entries(SWATCHES)
      .filter(([, s]) => contrast(s.hex, COLORS.background) < 3)
      .map(([nom]) => nom);
    expect(invisibles.sort()).toEqual(['beige', 'blanc', 'gris', 'jaune', 'orange', 'rose']);
  });

  it('douze couleurs, toutes distinctes', () => {
    const hex = Object.values(SWATCHES).map((s) => s.hex);
    expect(hex).toHaveLength(12);
    expect(new Set(hex).size).toBe(12);
  });
});
