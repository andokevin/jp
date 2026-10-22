/**
 * Paiement — la logique métier
 *
 * Transactions et invariants. Le service est le seul point d’entrée du
 * module pour les autres modules.
 */

import { rattraper } from './paiements.js';

export const service = {
  /** F4.10 (RB10) — le filet de fond : relire chez Papi ce qui reste en suspens. */
  rattrapage: { rattraper },
} as const;
