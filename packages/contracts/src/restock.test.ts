/** V2-7 — le contrat des alertes de retour en stock. */
import { describe, expect, it } from 'vitest';
import { FENETRE_RETOUR_MIN, PATHS, RestockAlertStateSchema } from './restock.js';

describe('retour en stock', () => {
  it('l’état : actif, rang à partir de 1, prévenue', () => {
    expect(
      RestockAlertStateSchema.safeParse({ active: true, position: 1, notified: false }).success,
    ).toBe(true);
    expect(
      RestockAlertStateSchema.safeParse({ active: true, position: 0, notified: false }).success,
    ).toBe(false);
  });

  it('la fenêtre et les chemins', () => {
    expect(FENETRE_RETOUR_MIN).toBe(30);
    expect(PATHS.alerte()).toBe('/variantes/:id/alerte');
    expect(PATHS.alerte('abc')).toBe('/variantes/abc/alerte');
  });
});
