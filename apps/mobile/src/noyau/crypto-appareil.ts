/**
 * Branche `crypto.randomUUID` et `crypto.getRandomValues` sur `expo-crypto`
 * (voir `crypto-global.ts`). Importé en premier par `app/_layout.tsx`, pour
 * son seul effet : avant tout écran, donc avant toute clé d'idempotence.
 *
 * Hors de `src/index.ts` : `expo-crypto` est natif, `vitest` ne le charge pas.
 */
import { getRandomValues, randomUUID } from 'expo-crypto';

import { completerCrypto, type CryptoPartiel, type ImplementationCrypto } from './crypto-global.js';

completerCrypto(globalThis as { crypto?: CryptoPartiel }, {
  randomUUID,
  getRandomValues: getRandomValues as ImplementationCrypto['getRandomValues'],
});
