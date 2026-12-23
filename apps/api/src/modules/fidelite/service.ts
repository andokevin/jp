/**
 * Fidelite — la logique métier
 *
 * Transactions et invariants. Le service est le seul point d’entrée du
 * module pour les autres modules.
 */
import { abonnements } from './abonnements.js';
import { parrainage } from './parrainage.js';
import { rang } from './rang.js';

export const service = {
  /**
   * V2-3 (F7.23) — prévenir les abonnées d'une boutique : une nouveauté
   * (première mise en ligne), une promotion lancée (le catalogue l'appelle).
   */
  abonnes: {
    prevenir: abonnements.prevenir,
    prevenirDirect: abonnements.prevenirDirect,
    prevenirPromotion: abonnements.prevenirPromotion,
    lister: abonnements.abonnes,
  },
  /**
   * V2-9 (F7.12) — le parrainage, appelé par la commande : les avantages à la
   * création, la commission réduite, la validation au paiement et à la confirmation.
   */
  parrainage: {
    avantages: parrainage.avantages,
    poserBon: parrainage.poserBon,
    tauxCommission: parrainage.tauxCommission,
    tauxBoutique: parrainage.tauxBoutique,
    surPayee: parrainage.surPayee,
    surConfirmee: parrainage.surConfirmee,
  },
  /**
   * V2-11 (F7.18, F7.6, F7.5) — le rang client : à la confirmation, le
   * balayage de nuit, « Mes clientes » et les paliers (routes `/boutique/*`
   * du catalogue).
   */
  rang: {
    surConfirmee: rang.surConfirmee,
    balayer: rang.balayer,
    lister: rang.lister,
    fiche: rang.fiche,
    fixerNote: rang.fixerNote,
    lirePaliers: rang.lirePaliers,
    fixerPaliers: rang.fixerPaliers,
  },
} as const;
