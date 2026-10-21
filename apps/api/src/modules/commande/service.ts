/**
 * Commande — la logique métier
 *
 * Transactions et invariants. Le service est le seul point d’entrée du
 * module pour les autres modules.
 */
import { recalculerDelais } from './delais.js';
import { changerStatut, peutPasser } from './machine.js';

export const service = {
  /**
   * F3.7 — la machine à états, pour les modules qui font avancer une
   * commande (F4.1 : payée ; F3.8 / F3.9 : annulée, remboursée).
   */
  machine: { changerStatut, peutPasser },
  /** F5.9 (RD-1) — le délai mesuré des boutiques, recalculé chaque nuit. */
  delais: { recalculer: recalculerDelais },
} as const;
