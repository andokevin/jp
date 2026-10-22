/**
 * Stock — codes d’erreur stables
 *
 * Code en majuscules, message traduit mg/fr, action possible indiquée.
 * Jamais de message générique : « code invalide » sans motif est un défaut,
 * pas une simplification.
 */
import { ErreurMetier } from '../../plateforme/erreurs.js';

export const ERREURS = {
  // ── Variantes (F1.2) ─────────────────────────────────────────────────────

  /**
   * RV-4 — une quantité cible sous le réservé, ou le retrait d'une variante
   * réservée. Nomme la variante (« M · Bleu ») et ce qui est réservé : la
   * boutique sait quelle case corriger.
   */
  VARIANTE_RESERVEE: (variante: string, reserved: number) =>
    new ErreurMetier('VARIANTE_RESERVEE', 409, 'error.variant_reserved', {
      variables: { variant: variante, reserved },
    }),

  // ── L'écran « Stock » (F1.6) ─────────────────────────────────────────────

  /**
   * RS-4 — le stock a bougé depuis que l'écran l'a lu (une vente, une
   * expiration) : la correction n'écrase rien, l'écran relit `current`.
   */
  STOCK_MODIFIE: (actuel: number) =>
    new ErreurMetier('STOCK_MODIFIE', 409, 'error.stock_changed', {
      variables: { current: actuel },
    }),

  // ── Réservation (F1.10) ──────────────────────────────────────────────────

  /** RR-5 — le stock physique ne suffit pas : il n'y a rien à attendre. */
  STOCK_INSUFFISANT: (disponible: number) =>
    new ErreurMetier('STOCK_INSUFFISANT', 409, 'error.stock_insufficient', {
      variables: { available: disponible },
    }),

  /** RR-11 — article hors ligne, boutique gelée, variante retirée. */
  RESERVATION_IMPOSSIBLE: () =>
    new ErreurMetier('RESERVATION_IMPOSSIBLE', 409, 'error.reservation_unavailable'),

  /**
   * F1.15 (RA-3) — la boutique ne peut pas encore encaisser (non vérifiée,
   * ou sans mobile money) : rien n'est réservé, le stock n'est pas bloqué
   * pour un achat qui ne pourrait pas être payé.
   */
  ENCAISSEMENT_INDISPONIBLE: () =>
    new ErreurMetier('ENCAISSEMENT_INDISPONIBLE', 409, 'error.payment_unavailable'),

  /** Annuler une réservation déjà expirée, consommée ou annulée. */
  RESERVATION_TERMINEE: () =>
    new ErreurMetier('RESERVATION_TERMINEE', 409, 'error.reservation_over'),

  /**
   * Revue F1.10 — annuler une réservation suspendue : un paiement est en
   * cours chez l'opérateur ; rendre la pièce maintenant la revendrait
   * pendant que l'argent part.
   */
  RESERVATION_EN_PAIEMENT: () =>
    new ErreurMetier('RESERVATION_EN_PAIEMENT', 409, 'error.reservation_paying'),

  /**
   * Revue F1.10 — la variante est trop disputée : le verrou n'a pas été
   * obtenu dans le délai (Prisma P2028). 503, on peut réessayer.
   */
  SERVICE_OCCUPE: () => new ErreurMetier('SERVICE_OCCUPE', 503, 'error.unavailable'),
} as const;

export type CodeErreur = keyof typeof ERREURS;
