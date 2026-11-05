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

  // ── Parrainage (V2-9, F7.12) ─────────────────────────────────────────────

  /** Son propre code : on ne se parraine pas. */
  PARRAINAGE_SOI: () => new ErreurMetier('PARRAINAGE_SOI', 409, 'error.referral_self'),
  /** Déjà rattachée à une marraine pour ce type. */
  PARRAINAGE_DEJA: () => new ErreurMetier('PARRAINAGE_DEJA', 409, 'error.referral_already'),
  /** Une commande déjà passée (acheteuse) ou une vente déjà faite (boutique). */
  PARRAINAGE_TROP_TARD: () =>
    new ErreurMetier('PARRAINAGE_TROP_TARD', 409, 'error.referral_too_late'),
  /** Un code de boutique saisi par un compte sans boutique. */
  PARRAINAGE_SANS_BOUTIQUE: () =>
    new ErreurMetier('PARRAINAGE_SANS_BOUTIQUE', 409, 'error.referral_no_shop'),
} as const;

export type CodeErreur = keyof typeof ERREURS;
