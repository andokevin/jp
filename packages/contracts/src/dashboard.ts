/**
 * Contrat — le tableau de bord de la boutique (F1.19, RC-4, R-H2)
 *
 * Spec : docs/specs/F1.19-vitrine-catalogue-dabord.md. **La mesure qui
 * compte** : la part du chiffre réalisée hors direct. Si elle reste
 * marginale, « vendre 24 h/24 » est décoratif.
 */
import { z } from 'zod';

/** Les origines d'une vente (`sale_origin` en base), dans l'ordre d'affichage. */
export const SALE_ORIGINS = ['direct', 'catalogue', 'clip', 'story', 'event'] as const;
export type SaleOrigin = (typeof SALE_ORIGINS)[number];

/** RC-4 — la période du tableau de bord. */
export const PERIODE_JOURS = 30;

export const OrigineChiffreSchema = z.object({
  origin: z.enum(SALE_ORIGINS),
  orders: z.number().int().min(0),
  revenueAriary: z.number().int().min(0),
});
export type OrigineChiffre = z.infer<typeof OrigineChiffreSchema>;

export const TableauDeBordSchema = z.object({
  periodeJours: z.number().int().positive(),
  /** Toutes les origines, même à zéro, dans l'ordre de `SALE_ORIGINS`. */
  origines: z.array(OrigineChiffreSchema).length(SALE_ORIGINS.length),
  total: z.object({
    orders: z.number().int().min(0),
    revenueAriary: z.number().int().min(0),
  }),
  /** Pour mille du chiffre ; `null` sans aucune vente sur la période. */
  partHorsDirectPourMille: z.number().int().min(0).max(1000).nullable(),
});
export type TableauDeBord = z.infer<typeof TableauDeBordSchema>;

/**
 * RC-4 — la part hors direct, en pour mille, arrondie à l'entier le plus
 * proche. `null` sans chiffre : 0 ‰ dirait « rien hors direct », ce qui est
 * faux quand il n'y a rien du tout.
 */
export function partHorsDirect(origines: readonly OrigineChiffre[]): number | null {
  const total = origines.reduce((s, o) => s + o.revenueAriary, 0);
  if (total === 0) return null;
  const hors = origines
    .filter((o) => o.origin !== 'direct')
    .reduce((s, o) => s + o.revenueAriary, 0);
  return Math.round((hors * 1000) / total);
}

/** Complète les origines absentes à zéro, dans l'ordre du contrat. */
export function completerOrigines(lues: readonly OrigineChiffre[]): readonly OrigineChiffre[] {
  const par = new Map(lues.map((o) => [o.origin, o]));
  return SALE_ORIGINS.map((origin) => par.get(origin) ?? { origin, orders: 0, revenueAriary: 0 });
}

export const PATHS = { tableauDeBord: '/boutique/tableau-de-bord' } as const;
