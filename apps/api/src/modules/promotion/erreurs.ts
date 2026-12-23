/**
 * Promotion — codes d’erreur stables
 *
 * Code en majuscules, message traduit mg/fr, action possible indiquée.
 * Jamais de message générique : « code invalide » sans motif est un défaut,
 * pas une simplification.
 */
import { ErreurMetier } from '../../plateforme/erreurs.js';

export const ERREURS = {
  /** V2-10 — dix promotions programmées ou en cours au plus : au-delà, plus personne ne les lit. */
  PROMOTIONS_TROP: () => new ErreurMetier('PROMOTIONS_TROP', 409, 'error.promotions_too_many'),
} as const;

export type CodeErreur = keyof typeof ERREURS;
