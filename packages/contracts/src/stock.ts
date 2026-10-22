/**
 * Contrat — stock (F1.6)
 *
 * Schémas Zod du domaine. **Le serveur valide avec, les clients infèrent
 * leurs types depuis.** Un changement ici doit casser le typage des
 * clients : c’est la preuve que le contrat est réellement partagé.
 *
 * Spec : `docs/specs/F1.6-stock.md`. L'état d'une variante (`stockState`) et
 * la cohérence d'un motif (`motifCoherent`) y vivent une seule fois : l'écran
 * éteint ce que le serveur refuserait.
 */
import { z } from 'zod';
import { pageSchema } from './common.js';

export const DOMAINE = 'stock' as const;

// ── Les motifs et les mouvements (RS-3, RS-5, D5) ───────────────────────────

/**
 * D5 — pourquoi une quantité a bougé, écrit dans `stock_movement.reference`.
 * `creation` et `grille` viennent de la fiche (F1.1, F1.2) ; les trois
 * autres, de l'écran « Stock ».
 */
export const STOCK_REASONS = ['creation', 'grille', 'reassort', 'correction', 'perte'] as const;
export type StockReason = (typeof STOCK_REASONS)[number];

/** RS-3 — les motifs qu'une boutique choisit à l'écran « Stock ». */
export const MANUAL_REASONS = ['reassort', 'correction', 'perte'] as const;
export type ManualReason = (typeof MANUAL_REASONS)[number];

/** Les types de mouvement de la base (`stock_movement_type`). */
export const MOVEMENT_TYPES = [
  'intake',
  'sale',
  'return_movement',
  'adjustment',
  'expiration',
] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

/**
 * RS-3 — un réassort fait monter le stock, une perte le fait baisser, une
 * correction va dans les deux sens. Un écart nul n'a pas de motif à juger.
 */
export function motifCoherent(motif: ManualReason, ecart: number): boolean {
  if (ecart === 0) return true;
  if (motif === 'reassort') return ecart > 0;
  if (motif === 'perte') return ecart < 0;
  return true;
}

/** Le motif que l'écran propose d'abord, selon le sens du changement. */
export function motifParDefaut(ecart: number): ManualReason {
  return ecart > 0 ? 'reassort' : 'correction';
}

// ── L'état d'une variante (RS-2, RS-6) ──────────────────────────────────────

export const THRESHOLD_MAX = 9999;
export const STOCK_STATES = ['ok', 'low', 'out'] as const;
export type StockState = (typeof STOCK_STATES)[number];

/**
 * RS-2 — `out` à zéro disponible, `low` au seuil ou dessous, `ok` sinon. Le
 * disponible est le stock moins le réservé, jamais le stock seul.
 */
export function stockState(available: number, threshold: number): StockState {
  if (available <= 0) return 'out';
  return available <= threshold ? 'low' : 'ok';
}

/** RS-1 — les trois filtres de l'écran. `low` comprend la rupture. */
export const STOCK_FILTERS = ['all', 'out', 'low'] as const;
export type StockFilter = (typeof STOCK_FILTERS)[number];

// ── Les formes échangées ────────────────────────────────────────────────────

/** Une ligne de l'écran « Stock ». */
export const StockRowSchema = z.object({
  variantId: z.uuid(),
  articleId: z.uuid(),
  articleName: z.string(),
  /** La vignette 160 de la première photo, jamais le détail (C1). */
  photo: z.string().nullable(),
  size: z.string(),
  color: z.string(),
  stock: z.number().int(),
  reserved: z.number().int(),
  available: z.number().int(),
  threshold: z.number().int(),
  state: z.enum(STOCK_STATES),
});
export type StockRow = z.infer<typeof StockRowSchema>;

export const StockListSchema = pageSchema(StockRowSchema);
export type StockList = z.infer<typeof StockListSchema>;

const quantite = z.number().int().min(0).max(9999);

/** `PUT /boutique/stock/:id` — RS-3, RS-4. */
export const StockSetSchema = z
  .object({
    quantity: quantite,
    /** RS-4 — le stock vu par l'écran ; changé entre-temps : 409 `STOCK_MODIFIE`. */
    expectedStock: quantite,
    reason: z.enum(MANUAL_REASONS),
  })
  .strict()
  .refine((s) => motifCoherent(s.reason, s.quantity - s.expectedStock), {
    path: ['reason'],
    message: 'incoherent',
  });
export type StockSet = z.infer<typeof StockSetSchema>;

/** `PUT /boutique/stock/:id/seuil` — RS-6. */
export const StockThresholdSchema = z
  .object({ threshold: z.number().int().min(0).max(THRESHOLD_MAX) })
  .strict();
export type StockThreshold = z.infer<typeof StockThresholdSchema>;

/** Un mouvement de l'historique (RS-5). `reason` : `null` pour une vente, une expiration… */
export const StockMovementSchema = z.object({
  id: z.uuid(),
  type: z.enum(MOVEMENT_TYPES),
  delta: z.number().int(),
  reason: z.enum(STOCK_REASONS).nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type StockMovement = z.infer<typeof StockMovementSchema>;

export const StockMovementListSchema = pageSchema(StockMovementSchema);
export type StockMovementList = z.infer<typeof StockMovementListSchema>;

export const PATHS = {
  stock: '/boutique/stock',
  variante: '/boutique/stock/:id',
  seuil: '/boutique/stock/:id/seuil',
  mouvements: '/boutique/stock/:id/mouvements',
} as const;

/** L'adresse du stock d'UNE variante. */
export function variantePath(id: string): string {
  return `${PATHS.stock}/${encodeURIComponent(id)}`;
}
