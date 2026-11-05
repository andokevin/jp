/** V2-7 — les alertes de retour côté écran, sans React Native. */
import { describe, expect, it } from 'vitest';
import type { restock } from '@jp/contracts';

import { LIBELLES_ALERTES } from './libelles.js';
import { statutAlerte, texteEtat } from './vue.js';

const fr = LIBELLES_ALERTES.fr;

describe('texteEtat', () => {
  it('rien avant la demande ; le rang ; « revenue » une fois prévenue', () => {
    expect(texteEtat(fr, { active: false, position: null, notified: false })).toBeNull();
    expect(texteEtat(fr, { active: true, position: 1, notified: false })).toBe(
      'Vous êtes la première sur la liste.',
    );
    expect(texteEtat(fr, { active: true, position: 3, notified: false })).toBe(
      'Vous êtes la 3ᵉ sur la liste.',
    );
    expect(texteEtat(fr, { active: true, position: null, notified: true })).toContain('revenue');
  });
});

describe('statutAlerte', () => {
  const base: restock.RestockAlert = {
    variantId: 'v',
    article: { id: 'a', name: 'Robe', thumb: null },
    size: 'S',
    color: '',
    createdAt: '2026-11-09T10:00:00Z',
    notifiedAt: null,
    available: 0,
  };
  it('en attente, revenue et disponible, revenue puis repartie', () => {
    expect(statutAlerte(fr, base)).toEqual({ texte: 'En attente', vif: false });
    expect(statutAlerte(fr, { ...base, notifiedAt: base.createdAt, available: 2 })).toEqual({
      texte: 'Revenue — disponible',
      vif: true,
    });
    expect(statutAlerte(fr, { ...base, notifiedAt: base.createdAt })).toMatchObject({ vif: false });
  });
});
