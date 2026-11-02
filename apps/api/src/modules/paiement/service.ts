/**
 * Paiement — la logique métier
 *
 * Transactions et invariants. Le service est le seul point d’entrée du
 * module pour les autres modules.
 */

import { rattraper, rattraperC4M } from './paiements.js';
import { rembourser, remboursementsDus, reverser, soldes, RefusArgent } from './reversements.js';

export const service = {
  /** F4.10 (RB10) — le filet de fond : relire chez Papi ce qui reste en suspens. */
  rattrapage: { rattraper, rattraperC4M },
  /** Lot MVP 6 — ce que JP doit et ce qu'il verse (commande d'exploitation seulement). */
  argent: { soldes, reverser, remboursementsDus, rembourser, RefusArgent },
} as const;
