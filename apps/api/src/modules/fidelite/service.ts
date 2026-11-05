/**
 * Fidelite — la logique métier
 *
 * Transactions et invariants. Le service est le seul point d’entrée du
 * module pour les autres modules.
 */
import { abonnements } from './abonnements.js';

export const service = {
  /**
   * V2-3 (F7.23) — prévenir les abonnées d'une boutique : une nouveauté
   * (première mise en ligne), une promotion lancée (le catalogue l'appelle).
   */
  abonnes: {
    prevenir: abonnements.prevenir,
    prevenirDirect: abonnements.prevenirDirect,
    lister: abonnements.abonnes,
  },
} as const;
