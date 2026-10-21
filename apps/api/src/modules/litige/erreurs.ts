/**
 * Litige — codes d’erreur stables
 *
 * Code en majuscules, message traduit mg/fr, action possible indiquée.
 * Jamais de message générique : « code invalide » sans motif est un défaut,
 * pas une simplification.
 */
import { ErreurMetier } from '../../plateforme/erreurs.js';

export const ERREURS = {
  /** F6.3 (RS-1) — rien n'est encore parti : c'est une annulation (F3.8), pas un signalement. */
  SIGNALEMENT_IMPOSSIBLE: () =>
    new ErreurMetier('SIGNALEMENT_IMPOSSIBLE', 409, 'error.dispute_not_possible'),

  /** F6.3 (RS-2) — un dossier est déjà ouvert pour cette commande. */
  DOSSIER_DEJA_OUVERT: () =>
    new ErreurMetier('DOSSIER_DEJA_OUVERT', 409, 'error.dispute_already_open'),

  /** F6.3 (RS-6) — réglé : le fil se lit seulement. */
  SIGNALEMENT_CLOS: () => new ErreurMetier('SIGNALEMENT_CLOS', 409, 'error.dispute_closed'),

  /** F6.3 (RS-5) — seule la boutique propose une solution. */
  PROPOSITION_RESERVEE: () =>
    new ErreurMetier('PROPOSITION_RESERVEE', 403, 'error.dispute_proposal_shop'),

  /** F6.3 (RS-6) — seule l'acheteuse dit que c'est réglé. */
  RESOLUTION_RESERVEE: () =>
    new ErreurMetier('RESOLUTION_RESERVEE', 403, 'error.dispute_resolve_buyer'),

  /** F6.1 (RV-1) — seule une commande reçue se note. */
  AVIS_IMPOSSIBLE: () => new ErreurMetier('AVIS_IMPOSSIBLE', 409, 'error.review_not_possible'),

  /** F6.1 (RV-3) — une commande ne se note qu'une fois. */
  AVIS_DEJA_LAISSE: () => new ErreurMetier('AVIS_DEJA_LAISSE', 409, 'error.review_already'),
} as const;

export type CodeErreur = keyof typeof ERREURS;
