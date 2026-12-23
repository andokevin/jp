/**
 * Contrat — le panier (F3.1) et son récapitulatif (F3.2)
 *
 * Spec : docs/specs/F3.1-panier.md. **Le panier n'a pas de table** : c'est
 * la projection des réservations actives du compte, groupées par boutique
 * (F1.16 §3). Une ligne porte sa réservation telle quelle — le minuteur de
 * l'écran est celui de F1.10.
 *
 * **Tous les montants sont calculés par le serveur**, en entiers d'ariary
 * (RB7, RZ-4) : le client affiche, il n'additionne jamais. Un total qu'on ne
 * peut pas encore connaître (pas d'adresse, une boutique qui ne livre pas
 * là) vaut `null` — jamais un chiffre partiel présenté comme complet.
 */
import { z } from 'zod';
import { ReservationSchema } from './reservation.js';
import { dateCalendaire, ShippingDelaySchema } from './shipping.js';
import { ShopSummarySchema } from './shop.js';

const montant = z.number().int().min(0);

/** `GET /panier?adresse=<uuid>` — sans adresse, les frais restent à choisir. */
export const CartQuerySchema = z.object({ adresse: z.uuid().optional() }).strict();
export type CartQuery = z.infer<typeof CartQuerySchema>;

export const CartLineSchema = z.object({
  /** La réservation active (F1.10) : identifiant, échéance, reste, suspension. */
  reservation: ReservationSchema,
  articleId: z.uuid(),
  name: z.string(),
  /** La vignette de la première photo, ou rien. */
  thumbUrl: z.string().min(1).nullable(),
  /** Bruts, mis en forme par `article.libelleVariante`. */
  size: z.string(),
  color: z.string(),
  /** Le prix courant de l'article ; F3.7 le fige dans la commande. */
  unitPriceAriary: montant,
  /** V2-2 (F1.9) — le prix barré d'une promotion en cours, pour l'afficher ; jamais facturé. */
  originalPriceAriary: montant.nullable().default(null),
  lineTotalAriary: montant,
});
export type CartLine = z.infer<typeof CartLineSchema>;

const ZoneSchema = z.object({ id: z.uuid(), name: z.string() });

/** F3.5 — les frais de la boutique pour l'adresse choisie. */
export const CartDeliverySchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('sansAdresse') }),
  z.object({
    status: z.literal('livrable'),
    zone: ZoneSchema,
    amountAriary: montant,
    transitDays: z.number().int().min(0),
  }),
  z.object({ status: z.literal('nonLivrable'), zone: ZoneSchema }),
]);
export type CartDelivery = z.infer<typeof CartDeliverySchema>;

export const CartGroupSchema = z.object({
  shop: ShopSummarySchema,
  lines: z.array(CartLineSchema).min(1),
  subtotalAriary: montant,
  delivery: CartDeliverySchema,
  /**
   * V2-10 (F7.22) — la livraison offerte par la boutique : les frais entiers,
   * ou 0 (pas de promotion, minimum pas atteint, frais inconnus).
   */
  shippingDiscountAriary: montant.default(0),
  /** V2-10 — le minimum d'articles qui offre la livraison ; `null` : aucune offre en cours. */
  freeShippingFromAriary: montant.nullable().default(null),
  /** V2-12 (F7.24) — l'offre réservée à mon palier, payée par la boutique. */
  tierDiscountAriary: montant.default(0),
  /** Le nom du palier de cette offre (« Offre clientes Or ») ; `null` : aucune. */
  tierName: z.string().nullable().default(null),
  /** V2-12 (F7.9) — mon code personnel, posé tout seul. */
  codeDiscountAriary: montant.default(0),
  /** Sous-total + frais − livraison offerte − offre de palier − code ; `null` sans frais connus. */
  totalAriary: montant.nullable(),
  /** F5.9 (RD-2) — le délai de préparation de la boutique ; `null` : pas encore connu. */
  shippingDelay: ShippingDelaySchema.nullable(),
  /** F5.9 (RD-3) — « Livré vers le … » (`AAAA-MM-JJ`) : délai connu et adresse livrable. */
  deliveredBy: dateCalendaire.nullable(),
});
export type CartGroup = z.infer<typeof CartGroupSchema>;

export const CartSchema = z.object({
  /** L'adresse des frais, telle que demandée ; `null` sans adresse. */
  addressId: z.uuid().nullable(),
  /** Les boutiques, dans l'ordre de leur plus ancienne réservation. */
  groups: z.array(CartGroupSchema),
  lineCount: z.number().int().min(0),
  subtotalAriary: montant,
  /** La somme des frais ; `null` si une boutique n'a pas de frais connus. */
  deliveryAriary: montant.nullable(),
  /** V2-10 — la somme des livraisons offertes. */
  shippingDiscountAriary: montant.default(0),
  totalAriary: montant.nullable(),
  /** DP-11 — une confirmation de paiement par boutique, annoncée avant de payer. */
  payments: z.number().int().min(0),
});
export type Cart = z.infer<typeof CartSchema>;

export const PATHS = { panier: '/panier' } as const;
