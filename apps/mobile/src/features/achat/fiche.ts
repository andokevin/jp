/**
 * F1.15 — ce que la fiche décide pour l'achat, en fonctions pures (sans
 * React Native : éprouvées à part, `achat-fiche.test.ts`).
 */
import type { storefront } from '@jp/contracts';

/**
 * Ce que le bas de fiche montre, décidé une fois (pur) : le bouton, un motif,
 * ou rien (épuisé, masqué, gelé — la fiche le dit déjà, F1.11).
 */
export function basDeFiche(
  f: Pick<
    storefront.ArticlePublic,
    'buyable' | 'listed' | 'soldOut' | 'salesOpen' | 'directPurchase' | 'paymentOpen'
  >,
): 'bouton' | 'encaissement' | 'direct' | 'rien' {
  // Revue — le gel d'abord : une boutique gelée ne s'achète ni en direct
  // ni hors direct, « s'achète pendant les directs » serait faux.
  if (!f.listed || f.soldOut || !f.salesOpen) return 'rien';
  if (!f.directPurchase) return 'direct';
  if (!f.paymentOpen) return 'encaissement';
  return f.buyable ? 'bouton' : 'rien';
}

/** Les paramètres de retour (forme de `resumeTarget`, F0.10). */
export interface RepriseFiche {
  readonly variantId: string | null;
  readonly quantite: number;
}

export function lireReprise(params: {
  readonly variante?: string | string[];
  readonly quantite?: string | string[];
}): RepriseFiche | null {
  const q = Number(Array.isArray(params.quantite) ? params.quantite[0] : params.quantite);
  if (!Number.isInteger(q) || q < 1) return null;
  const v = Array.isArray(params.variante) ? params.variante[0] : params.variante;
  return { variantId: v ?? null, quantite: q };
}
