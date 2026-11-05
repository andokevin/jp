/**
 * Direct — codes d’erreur stables
 *
 * Code en majuscules, message traduit mg/fr, action possible indiquée.
 */
import { ErreurMetier } from '../../plateforme/erreurs.js';

export const ERREURS = {
  /** F2.3 — un autre direct de la boutique est en cours ou en pause : l'arrêter d'abord. */
  DIRECT_DEJA_EN_COURS: () =>
    new ErreurMetier('DIRECT_DEJA_EN_COURS', 409, 'error.live_already_running'),

  /** Une action qui n'a pas de sens dans l'état du direct (démarrer un direct terminé…). */
  DIRECT_ETAT: () => new ErreurMetier('DIRECT_ETAT', 409, 'error.live_wrong_state'),

  /** F2.10 — écrire dans le chat d'un direct qui n'est pas en cours. */
  DIRECT_FERME: () => new ErreurMetier('DIRECT_FERME', 409, 'error.live_closed'),
} as const;

export type CodeErreur = keyof typeof ERREURS;
