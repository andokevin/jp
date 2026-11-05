/**
 * Fidelite — codes d’erreur stables
 *
 * Code en majuscules, message traduit mg/fr, action possible indiquée.
 * Jamais de message générique : « code invalide » sans motif est un défaut,
 * pas une simplification.
 */
import { ErreurMetier } from '../../plateforme/erreurs.js';

export const ERREURS = {
  /** V2-3 (F7.1) — suivre sa propre boutique n'a pas de sens, et gonflerait le compteur. */
  ABONNEMENT_SOI: () => new ErreurMetier('ABONNEMENT_SOI', 409, 'error.follow_self'),
} as const;

export type CodeErreur = keyof typeof ERREURS;
