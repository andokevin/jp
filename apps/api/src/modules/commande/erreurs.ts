/**
 * Commande — codes d’erreur stables
 *
 * Code en majuscules, message traduit mg/fr, action possible indiquée.
 * Jamais de message générique : « code invalide » sans motif est un défaut,
 * pas une simplification.
 */
import { ErreurMetier } from '../../plateforme/erreurs.js';

export const ERREURS = {
  /** F3.7 (RC-2) — aucune réservation active de cette boutique : rien à commander. */
  PANIER_VIDE: () => new ErreurMetier('PANIER_VIDE', 409, 'error.order_nothing'),

  /** F3.7 (RC-3, P4) — pas de tarif pour la zone de l'adresse. */
  NE_LIVRE_PAS_ICI: () => new ErreurMetier('NE_LIVRE_PAS_ICI', 409, 'error.order_not_deliverable'),

  /** F3.7 (RC-5) — une réservation de la boutique est suspendue : un paiement court. */
  COMMANDE_EN_PAIEMENT: () =>
    new ErreurMetier('COMMANDE_EN_PAIEMENT', 409, 'error.order_in_payment'),

  /** F3.7 (RC-1) — la boutique est gelée ou n'encaisse pas. */
  ENCAISSEMENT_INDISPONIBLE: () =>
    new ErreurMetier('ENCAISSEMENT_INDISPONIBLE', 409, 'error.payment_unavailable'),

  /** F3.7 (RC-7) — une transition que la machine ne liste pas. */
  TRANSITION_INTERDITE: (de: string, vers: string) =>
    new ErreurMetier('TRANSITION_INTERDITE', 409, 'error.order_transition', {
      variables: { from: de, to: vers },
    }),

  /** F3.7 (RC-7) — le statut a bougé entre la lecture et l'écriture. */
  COMMANDE_MODIFIEE: () => new ErreurMetier('COMMANDE_MODIFIEE', 409, 'error.order_changed'),

  /** F3.8 (RA-3) — déjà expédiée : c'est un retour (F5.8), plus une annulation. */
  COMMANDE_EXPEDIEE: () =>
    new ErreurMetier('COMMANDE_EXPEDIEE', 409, 'error.order_already_shipped'),

  /** F5.11 (RF-2) — reçue, annulée ou remboursée : le fil se lit seulement. */
  FIL_FERME: () => new ErreurMetier('FIL_FERME', 409, 'error.handover_closed'),

  /** F5.11 (RF-4) — le point est convenu : il ne bouge plus. */
  POINT_CONVENU: () => new ErreurMetier('POINT_CONVENU', 409, 'error.handover_agreed'),

  /** F5.11 (RF-3) — on n'accepte pas sa propre proposition. */
  ACCORD_PAR_L_AUTRE: () =>
    new ErreurMetier('ACCORD_PAR_L_AUTRE', 409, 'error.handover_own_proposal'),

  /** F5.11 (RF-4) — la proposition a changé depuis qu'on l'a lue (ou il n'y en a plus). */
  PROPOSITION_CHANGEE: () => new ErreurMetier('PROPOSITION_CHANGEE', 409, 'error.handover_changed'),

  /** F5.11 (RF-3) — le moment est passé, ou à plus de 60 jours. */
  MOMENT_HORS_DELAI: () =>
    new ErreurMetier('MOMENT_HORS_DELAI', 400, 'error.handover_time', {
      champs: { time: 'error.handover_time' },
    }),
} as const;

export type CodeErreur = keyof typeof ERREURS;
