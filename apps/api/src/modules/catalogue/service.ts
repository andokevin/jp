/**
 * Catalogue — la logique métier
 *
 * Transactions et invariants. Le service est le seul point d’entrée du
 * module pour les autres modules.
 */

import { boutique } from './boutique.js';

export const service = {
  /** F3.5 — la boutique de la session, ou 403 `BOUTIQUE_ABSENTE` (tarifs de livraison). */
  boutique: { exiger: boutique.exiger },
} as const;
