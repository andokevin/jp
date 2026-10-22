/**
 * Contrat — commande
 *
 * Schémas Zod du domaine. **Le serveur valide avec, les clients infèrent
 * leurs types depuis.** Un changement ici doit casser le typage des
 * clients : c’est la preuve que le contrat est réellement partagé.
 *
 * F3.7 — spec : docs/specs/F3.7-commande.md. **Une commande par boutique**
 * (`DP-11`) : prix, frais et commission y sont figés ; le numéro lisible
 * (« #1042 ») sert à l'oral.
 */
import { z } from 'zod';
import { ShopSummarySchema } from './shop.js';

export const DOMAINE = 'commande' as const;

/** CDC §4.1 — les statuts ; les transitions permises sont côté serveur (`machine.ts`). */
export const ORDER_STATUSES = [
  'draft',
  'awaiting_payment',
  'paid',
  'awaiting_threshold',
  'preparing',
  'shipped',
  'delivered',
  'confirmed',
  'cancelled',
  'refunded',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

const montant = z.number().int().min(0);

// ── F3.8 / F3.9 — l'annulation ──────────────────────────────────────────────

/**
 * F3.8 — l'acheteuse annule tant que rien n'est parti : en attente de
 * paiement, payée, en attente du seuil, en préparation. Expédiée : le retour
 * (F5.8), pas l'annulation.
 */
export const ANNULABLE_PAR_ACHETEUSE = [
  'awaiting_payment',
  'paid',
  'awaiting_threshold',
  'preparing',
] as const satisfies readonly OrderStatus[];

export const peutAnnulerAcheteuse = (s: OrderStatus): boolean =>
  (ANNULABLE_PAR_ACHETEUSE as readonly OrderStatus[]).includes(s);

/** F3.8 — le motif de l'acheteuse : facultatif (un motif obligatoire produit des motifs faux). */
export const BUYER_CANCEL_REASONS = ['plus_besoin', 'erreur_taille', 'trop_long', 'autre'] as const;
export type BuyerCancelReason = (typeof BUYER_CANCEL_REASONS)[number];

/** `POST /commandes/:id/annuler` (acheteuse). */
export const OrderCancelSchema = z
  .object({ reason: z.enum(BUYER_CANCEL_REASONS).optional() })
  .strict();
export type OrderCancel = z.infer<typeof OrderCancelSchema>;

export const OrderCancellationSchema = z.object({
  by: z.enum(['buyer', 'shop']),
  /** Le code du motif, ou `null` (l'acheteuse n'en a pas donné). */
  reason: z.string().nullable(),
  at: z.iso.datetime({ offset: true }),
});
export type OrderCancellation = z.infer<typeof OrderCancellationSchema>;

/** `POST /commandes` — la boutique du panier à commander, l'adresse de livraison. */
export const OrderCreateSchema = z.object({ shopId: z.uuid(), addressId: z.uuid() }).strict();
export type OrderCreate = z.infer<typeof OrderCreateSchema>;

export const OrderLineSchema = z.object({
  id: z.uuid(),
  articleId: z.uuid(),
  name: z.string(),
  thumbUrl: z.string().min(1).nullable(),
  size: z.string(),
  color: z.string(),
  quantity: z.number().int().min(1),
  /** Figé à la commande. */
  unitPriceAriary: montant,
  lineTotalAriary: montant,
});
export type OrderLine = z.infer<typeof OrderLineSchema>;

export const OrderSchema = z.object({
  id: z.uuid(),
  /** Les chiffres seuls (« 1042 ») ; `formatNumero` les affiche. */
  number: z.string().min(1),
  status: z.enum(ORDER_STATUSES),
  shop: ShopSummarySchema,
  lines: z.array(OrderLineSchema),
  subtotalAriary: montant,
  shippingFeeAriary: montant,
  totalAriary: montant,
  addressId: z.uuid().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  /** F3.8 / F3.9 — `null` tant qu'elle n'est pas annulée. */
  cancellation: OrderCancellationSchema.nullable(),
});
export type Order = z.infer<typeof OrderSchema>;

/** `GET /commandes` — les plus récentes d'abord. */
export const OrderListSchema = z.object({ items: z.array(OrderSchema) });
export type OrderList = z.infer<typeof OrderListSchema>;

/** « #1042 » — la forme dite et affichée. */
export const formatNumero = (numero: string): string => `#${numero}`;

export const PATHS = {
  commandes: '/commandes',
  commande: (id: string) => `/commandes/${encodeURIComponent(id)}`,
  annuler: (id: string) => `/commandes/${encodeURIComponent(id)}/annuler`,
} as const;
