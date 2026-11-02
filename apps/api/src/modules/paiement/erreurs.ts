/**
 * Paiement — codes d’erreur stables
 *
 * Code en majuscules, message traduit mg/fr, action possible indiquée.
 * Jamais de message générique : « code invalide » sans motif est un défaut,
 * pas une simplification.
 */
import { ErreurMetier } from '../../plateforme/erreurs.js';

export const ERREURS = {
  /** F4.1 — Papi non configuré, ou ne répond pas : rien n'est perdu, réessayer. */
  PAIEMENT_INDISPONIBLE: () =>
    new ErreurMetier('PAIEMENT_INDISPONIBLE', 503, 'error.payment_provider_unavailable'),

  /** F4.1 (RP-1) — la commande n'attend plus de paiement (payée, annulée…). */
  COMMANDE_NON_PAYABLE: () =>
    new ErreurMetier('COMMANDE_NON_PAYABLE', 409, 'error.order_not_payable'),

  /** F4.1 (RP-2) — une réservation de la commande a expiré avant le paiement. */
  RESERVATION_EXPIREE: () =>
    new ErreurMetier('RESERVATION_EXPIREE', 409, 'error.order_reservation_expired'),

  /** F4.1 (RP-6) — une notification dont le jeton ne correspond pas. */
  NOTIFICATION_REFUSEE: () =>
    new ErreurMetier('NOTIFICATION_REFUSEE', 403, 'error.payment_notification_refused'),

  /** Lot P — un paiement vit déjà chez l'autre prestataire : il se termine ou expire d'abord. */
  PAIEMENT_EN_COURS: () => new ErreurMetier('PAIEMENT_EN_COURS', 409, 'error.payment_in_progress'),

  /** Lot P — C4M refuse la demande MVola (numéro, montant) : rien n'est débité. */
  NUMERO_MVOLA_REFUSE: () =>
    new ErreurMetier('NUMERO_MVOLA_REFUSE', 409, 'error.mvola_request_refused'),
} as const;

export type CodeErreur = keyof typeof ERREURS;
