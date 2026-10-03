/**
 * F0.7 — la géométrie du badge vérifié
 *
 * Le rendu React Native ne s'éprouve pas dans Node ; la géométrie, si. C'est
 * elle qui porte la promesse du terrain : un badge qu'on ouvre au doigt.
 */
import { describe, expect, it } from 'vitest';
import { MIN_TAP_TARGET } from '@jp/ui';

import { hauteurPastille, zoneTouchable } from './badge.js';

const TAILLES = ['small', 'medium', 'large'] as const;

describe('F0.7 — le badge se touche au doigt', () => {
  it('la zone sensible atteint 48 dp de haut aux trois tailles', () => {
    for (const taille of TAILLES) {
      const z = zoneTouchable(taille);
      expect(hauteurPastille(taille) + z.top + z.bottom, taille).toBeGreaterThanOrEqual(
        MIN_TAP_TARGET,
      );
    }
  });

  it('la pastille visible, elle, reste petite', () => {
    // Sans quoi le badge écraserait le nom de la boutique sur une ligne de liste.
    expect(hauteurPastille('small')).toBeLessThan(MIN_TAP_TARGET);
  });

  it('la zone ne s’élargit pas : elle mordrait sur le nom de la boutique', () => {
    for (const taille of TAILLES) {
      const z = zoneTouchable(taille);
      expect([z.left, z.right], taille).toEqual([0, 0]);
    }
  });

  it('les tailles se suivent', () => {
    const [p, m, g] = TAILLES.map(hauteurPastille);
    expect(p).toBeLessThan(m!);
    expect(m).toBeLessThan(g!);
  });
});
