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
} as const;
