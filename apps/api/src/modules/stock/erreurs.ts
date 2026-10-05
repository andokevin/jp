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
} as const;

export type CodeErreur = keyof typeof ERREURS;
