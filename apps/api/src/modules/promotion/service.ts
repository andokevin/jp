/**
 * Promotion — la logique métier
 *
 * Transactions et invariants. Le service est le seul point d’entrée du
 * module pour les autres modules.
 */
import { promotions } from './promotions.js';

export const service = {
  /**
   * V2-10 (F7.22) — la livraison offerte en cours (panier) et le balayage
   * du travailleur `fin-promotions`.
   */
  promotions: {
    livraisonOfferte: promotions.livraisonOfferte,
    balayer: promotions.balayer,
  },
} as const;
