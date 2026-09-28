/**
 * F0.3 (RR-3) — la règle de concordance, pure : des déclarations et un
 * historique en entrée, un score et les points comparés en sortie. Aucune
 * base ici ; la lecture de l'historique est dans `recuperation.ts`.
 */

export interface Declarations {
  readonly firstName: string;
  readonly lastOrder?: string | undefined;
  readonly amount?: number | undefined;
  readonly phone?: string | undefined;
}

/** Ce que le compte a réellement vécu. Vide pour une adresse sans compte. */
export interface Historique {
  readonly firstName: string | null;
  /** Le téléphone du compte et ceux de ses adresses de livraison, normalisés. */
  readonly phones: readonly string[];
  /** Les 3 dernières commandes : noms d'articles et total. */
  readonly orders: readonly { readonly articles: readonly string[]; readonly total: number }[];
}

export interface Points {
  readonly firstName: boolean;
  readonly phone: boolean;
  readonly lastOrder: boolean;
  readonly amount: boolean;
}

export interface Verdict {
  readonly score: number;
  readonly points: Points;
  readonly accepted: boolean;
}

export const POIDS = { firstName: 1, phone: 2, lastOrder: 2, amount: 1 } as const;
export const SEUIL = 4;

export function concordance(_d: Declarations, _h: Historique): Verdict {
  throw new Error('F0.3 — concordance : issue #523');
}
