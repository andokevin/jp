/**
 * Catalogue — codes d’erreur stables
 *
 * Code en majuscules, message traduit mg/fr, action possible indiquée.
 * Jamais de message générique : « code invalide » sans motif est un défaut,
 * pas une simplification.
 */
import type { article } from '@jp/contracts';
import { ErreurMetier } from '../../plateforme/erreurs.js';

export const ERREURS = {
  // ── Boutique (F1.1, RA-1) ────────────────────────────────────────────────

  /** Une route `/boutique/*` appelée par un compte sans boutique. */
  BOUTIQUE_ABSENTE: () => new ErreurMetier('BOUTIQUE_ABSENTE', 403, 'error.shop_absent'),

  /** DP-02 — un compte qui a déjà acheté est un compte acheteur, pour toujours. */
  COMPTE_ACHETEUR: () => new ErreurMetier('COMPTE_ACHETEUR', 409, 'error.buyer_account'),

  // ── Article (F1.1) ───────────────────────────────────────────────────────

  /** R-Y1 — un univers fermé ne reçoit pas d'article. */
  UNIVERS_FERME: () => new ErreurMetier('UNIVERS_FERME', 409, 'error.universe_closed'),

  /** RA-5 — un corps qui n'est pas une image lisible. */
  PHOTO_INVALIDE: () => new ErreurMetier('PHOTO_INVALIDE', 400, 'error.photo_invalid'),

  /**
   * D3 — une photo inconnue, d'une autre boutique ou déjà rattachée à un autre
   * article : la même réponse pour les trois, qui ne dit rien des photos des
   * autres.
   */
  PHOTO_INDISPONIBLE: () => new ErreurMetier('PHOTO_INDISPONIBLE', 409, 'error.photo_unavailable'),

  // ── États (F1.7) ─────────────────────────────────────────────────────────

  /**
   * RE-3, RE-7 — mettre en ligne (ou garder en ligne) une fiche incomplète.
   * Les champs manquants sont nommés : l'écran sait quoi demander.
   */
  ARTICLE_INCOMPLET: (manque: readonly article.MissingField[]) =>
    new ErreurMetier('ARTICLE_INCOMPLET', 409, 'error.article_incomplete', {
      champs: Object.fromEntries(manque.map((m) => [m, 'manquant'])),
    }),

  /**
   * F1.18 (RF-2) — des mesures hors bornes, d'un point que le gabarit n'a
   * pas, ou sans catégorie qui se mesure. `champs` : `measurements.<point>`
   * → `hors_bornes` | `non_applicable`, ou `measurements` → `sans_categorie`.
   */
  MESURES_INVALIDES: (champs: Readonly<Record<string, string>>) =>
    new ErreurMetier('MESURES_INVALIDES', 400, 'error.measurements_invalid', { champs }),

  /** RE-2 — une transition qui n'existe pas (brouillon → masqué). */
  TRANSITION_INTERDITE: () =>
    new ErreurMetier('TRANSITION_INTERDITE', 409, 'error.transition_forbidden'),

  // ── Retour en stock (V2-7, F7.4) ─────────────────────────────────────────

  /** Une alerte sur une taille disponible : on la prend tout de suite, on ne l'attend pas. */
  ALERTE_INUTILE: () => new ErreurMetier('ALERTE_INUTILE', 409, 'error.restock_available'),

  // ── Questions (V2-6, F1.20) ──────────────────────────────────────────────

  /** Une boutique ne pose pas de question sur son propre article. */
  QUESTION_SOI: () => new ErreurMetier('QUESTION_SOI', 409, 'error.question_self'),

  // ── Promotion (V2-2, F1.9) ───────────────────────────────────────────────

  /** Un autre prix pendant une promotion : il se change par la promotion, ou après l'avoir arrêtée. */
  PROMOTION_EN_COURS: () => new ErreurMetier('PROMOTION_EN_COURS', 409, 'error.promotion_running'),
} as const;

export type CodeErreur = keyof typeof ERREURS;
