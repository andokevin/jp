/**
 * Livraison — la logique métier
 *
 * Transactions et invariants. Le service est le seul point d’entrée du
 * module pour les autres modules.
 */
import { frais } from './zones.js';

export const service = {
  /** F3.2 — les frais d'une boutique pour une adresse du compte (RZ-4) ; 404 si elle n'est pas à lui. */
  frais,
} as const;
