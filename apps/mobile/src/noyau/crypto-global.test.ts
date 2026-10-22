import { describe, expect, it } from 'vitest';

import { completerCrypto, type CryptoPartiel, type ImplementationCrypto } from './crypto-global.js';

const IMPL: ImplementationCrypto = {
  randomUUID: () => '00000000-0000-4000-8000-000000000000',
  getRandomValues: (t) => t,
};

describe('completerCrypto', () => {
  it('sans `crypto` (React Native) : les deux fonctions sont posées', () => {
    const cible: { crypto?: CryptoPartiel } = {};
    completerCrypto(cible, IMPL);
    expect(cible.crypto?.randomUUID?.()).toBe('00000000-0000-4000-8000-000000000000');
    expect(cible.crypto?.getRandomValues).toBe(IMPL.getRandomValues);
  });

  it('ce qui existe déjà est gardé', () => {
    const propre = () => 'propre';
    const cible: { crypto?: CryptoPartiel } = { crypto: { randomUUID: propre } };
    completerCrypto(cible, IMPL);
    expect(cible.crypto?.randomUUID).toBe(propre);
    expect(cible.crypto?.getRandomValues).toBe(IMPL.getRandomValues);
  });
});
