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

  // ── Lot R — les retraits ────────────────────────────────────────────────

  /** Boutique non vérifiée, ou sans numéro mobile money : rien à qui verser (DP-16). */
  RETRAIT_IMPOSSIBLE: () =>
    new ErreurMetier('RETRAIT_IMPOSSIBLE', 403, 'error.withdrawal_not_allowed'),

  /** Sous le paramètre `retrait_minimum_ar`. */
  RETRAIT_SOUS_MINIMUM: (minimum: string) =>
    new ErreurMetier('RETRAIT_SOUS_MINIMUM', 409, 'error.withdrawal_below_minimum', {
      variables: { minimum },
    }),

  /** Au-delà du disponible (commandes reçues sans signalement, moins versé et bloqué). */
  RETRAIT_AU_DELA_DU_DISPONIBLE: (available: string) =>
    new ErreurMetier('RETRAIT_AU_DELA_DU_DISPONIBLE', 409, 'error.withdrawal_over_available', {
      variables: { available },
    }),

  /** Un seul retrait en cours par boutique. */
  RETRAIT_EN_COURS: () => new ErreurMetier('RETRAIT_EN_COURS', 409, 'error.withdrawal_pending'),
} as const;

export type CodeErreur = keyof typeof ERREURS;
