/**
 * Mobile — fil « Abonnements » (V2-5 : F7.17)
 *
 * Les nouveautés, promotions et directs des boutiques suivies ; des
 * suggestions à part quand le fil est vide.
 */
export const DOMAINE = 'fil' as const;

export { ClientFil } from './api.js';
export { useFil, type EtatFil } from './hooks/useFil.js';
export { EcranFil } from './ecrans/EcranFil.js';
export { LIBELLES_FIL, type LibellesFil } from './libelles.js';
export { LienFil } from './composants/LienFil.js';
