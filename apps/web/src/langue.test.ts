/** F0.8 — la langue du web au démarrage, et sa mémoire */
import { describe, expect, it } from 'vitest';

import { CLE_LANGUE, langueAuDemarrage, memoriserLangue } from './langue.js';

const stockage = (valeurs: Record<string, string> = {}) => ({
  getItem: (k: string) => valeurs[k] ?? null,
  setItem: (k: string, v: string) => {
    valeurs[k] = v;
  },
});

describe('F0.8 — web', () => {
  it('le choix mémorisé l’emporte sur le navigateur', () => {
    const s = stockage();
    memoriserLangue('fr', s);
    expect(langueAuDemarrage(['mg-MG'], s)).toBe('fr');
  });

  it('sans choix : le navigateur s’il parle mg ou fr, sinon le malgache', () => {
    expect(langueAuDemarrage(['fr-FR'], stockage())).toBe('fr');
    expect(langueAuDemarrage(['en-US'], stockage())).toBe('mg');
  });

  it('un stockage qui lève ne casse pas la page', () => {
    const boite = {
      getItem: () => {
        throw new Error('bloqué');
      },
      setItem: () => {
        throw new Error('bloqué');
      },
    };
    expect(langueAuDemarrage(['fr-FR'], boite)).toBe('fr');
    expect(() => memoriserLangue('mg', boite)).not.toThrow();
    expect(CLE_LANGUE).toBe('jp.preference.langue');
  });

  it('un ACCÈS à localStorage qui lève ne casse pas non plus la page', () => {
    const avant = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('bloqué', 'SecurityError');
      },
    });
    try {
      expect(langueAuDemarrage(['en-US'])).toBe('mg');
      expect(() => memoriserLangue('fr')).not.toThrow();
    } finally {
      if (avant) Object.defineProperty(globalThis, 'localStorage', avant);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });
});
