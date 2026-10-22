/**
 * Livraison — codes d’erreur stables
 *
 * Code en majuscules, message traduit mg/fr, action possible indiquée.
 * Jamais de message générique : « code invalide » sans motif est un défaut,
 * pas une simplification.
 */
import { ErreurMetier } from '../../plateforme/erreurs.js';

export const ERREURS = {
  /** F3.3 (RD-2) — le carnet est plein : en supprimer une pour en ajouter. */
  ADRESSES_TROP_NOMBREUSES: (max: number) =>
    new ErreurMetier('ADRESSES_TROP_NOMBREUSES', 409, 'error.addresses_too_many', {
      variables: { max },
    }),
} as const;

export type CodeErreur = keyof typeof ERREURS;
