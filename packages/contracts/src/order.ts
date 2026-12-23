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
import { SALE_ORIGINS } from './dashboard.js';
import { dateCalendaire } from './shipping.js';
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

/**
 * F3.9 — la boutique annule une commande PAYÉE, jamais encore partie. Le motif
 * est **obligatoire** (elle est en position de force) ; « Autre » exige un
 * texte.
 */
export const ANNULABLE_PAR_BOUTIQUE = [
  'paid',
  'awaiting_threshold',
  'preparing',
] as const satisfies readonly OrderStatus[];

export const peutAnnulerBoutique = (s: OrderStatus): boolean =>
  (ANNULABLE_PAR_BOUTIQUE as readonly OrderStatus[]).includes(s);

export const SHOP_CANCEL_REASONS = [
  'stock_epuise',
  'article_abime',
  'erreur_prix',
  'autre',
] as const;
export type ShopCancelReason = (typeof SHOP_CANCEL_REASONS)[number];

/** `POST /boutique/commandes/:id/annuler`. */
export const ShopOrderCancelSchema = z
  .object({
    reason: z.enum(SHOP_CANCEL_REASONS),
    note: z.string().trim().min(1).max(200).optional(),
  })
  .strict()
  .refine((x) => x.reason !== 'autre' || x.note !== undefined, {
    path: ['note'],
    message: 'Précisez le motif.',
  });
export type ShopOrderCancel = z.infer<typeof ShopOrderCancelSchema>;

// ── F5.2 — la frise de livraison, identique des deux côtés ───────────────────

/** Comment la boutique a fait partir le colis — **déclaré, vérifié par personne** (R-L9). */
export const SHIPPING_METHODS = ['coursier', 'transporteur', 'main_propre'] as const;
export type ShippingMethod = (typeof SHIPPING_METHODS)[number];

/** Les cinq étapes de la frise (R-L3) : la même pour l'acheteuse et pour la boutique. */
export const TIMELINE_STEPS = ['paid', 'preparing', 'shipped', 'delivered', 'confirmed'] as const;
export type TimelineStepStatus = (typeof TIMELINE_STEPS)[number];

export const TimelineStepSchema = z.object({
  status: z.enum(TIMELINE_STEPS),
  at: z.iso.datetime({ offset: true }),
  /** Qui l'a fait : `null` pour « Payée » (le prestataire de paiement). */
  by: z.enum(['buyer', 'shop']).nullable(),
});
export type TimelineStep = z.infer<typeof TimelineStepSchema>;

/**
 * F5.2 — l'étape suivante que la BOUTIQUE peut déclarer depuis un statut
 * (payée → en préparation → expédiée → livrée) ; `null` : rien à faire. La
 * confirmation de réception est à l'acheteuse seule.
 */
export const SUIVANT_BOUTIQUE: Readonly<
  Partial<Record<OrderStatus, 'preparing' | 'shipped' | 'delivered'>>
> = { paid: 'preparing', preparing: 'shipped', shipped: 'delivered' };

/** F5.2 — l'acheteuse confirme la réception d'un colis expédié ou livré. */
export const peutConfirmerReception = (s: OrderStatus): boolean =>
  s === 'shipped' || s === 'delivered';

/** `POST /boutique/commandes/:id/statut` — l'étape suivante, et le moyen pour « Expédiée ». */
export const ShopOrderAdvanceSchema = z
  .object({
    status: z.enum(['preparing', 'shipped', 'delivered']),
    method: z.enum(SHIPPING_METHODS).optional(),
  })
  .strict()
  .refine((x) => x.method === undefined || x.status === 'shipped', {
    path: ['method'],
    message: 'Le moyen ne se déclare qu’à l’expédition.',
  });
export type ShopOrderAdvance = z.infer<typeof ShopOrderAdvanceSchema>;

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
  /** V2-9 (R-U7) — la remise retenue sur la ligne (parrainage), nommée sur la facture. */
  lineDiscountAriary: montant.default(0),
});
export type OrderLine = z.infer<typeof OrderLineSchema>;

export const OrderSchema = z.object({
  id: z.uuid(),
  /** Les chiffres seuls (« 1042 ») ; `formatNumero` les affiche. */
  number: z.string().min(1),
  status: z.enum(ORDER_STATUSES),
  /** F3.14 (R-H2) — d'où vient la vente : une donnée, jamais une règle. */
  origin: z.enum(SALE_ORIGINS),
  shop: ShopSummarySchema,
  lines: z.array(OrderLineSchema),
  subtotalAriary: montant,
  shippingFeeAriary: montant,
  /** V2-10 (F7.22) — la livraison offerte par la boutique. */
  shippingDiscountAriary: montant.default(0),
  /** V2-12 (F7.24) — l'offre réservée à un palier, payée par la boutique. */
  tierDiscountAriary: montant.default(0),
  /** V2-12 (F7.9) — le code personnel de la boutique. */
  codeDiscountAriary: montant.default(0),
  /** V2-9 (F7.12) — la réduction de parrainage (première commande), payée par JP. */
  referralDiscountAriary: montant.default(0),
  /** V2-9 — le bon de parrainage utilisé, payé par JP. */
  creditAriary: montant.default(0),
  /** Ce qui est payé : sous-total + livraison − livraison offerte − réduction − bon. */
  totalAriary: montant,
  addressId: z.uuid().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  /** F3.8 / F3.9 — `null` tant qu'elle n'est pas annulée. */
  cancellation: OrderCancellationSchema.nullable(),
  /** F5.2 — les étapes franchies, dans l'ordre ; vide avant le paiement. */
  timeline: z.array(TimelineStepSchema),
  /** F5.2 — le moyen déclaré à l'expédition, ou `null`. */
  shippingMethod: z.enum(SHIPPING_METHODS).nullable(),
  /** F5.9 (RD-4) — la livraison annoncée à l'achat (`AAAA-MM-JJ`), figée ; `null` sans annonce. */
  announcedDeliveryBy: dateCalendaire.nullable(),
  /** F6.1 — l'avis laissé sur la commande (sa note), ou `null`. */
  review: z.object({ note: z.number().int().min(1).max(5) }).nullable(),
  /** F6.3 — le dernier signalement de la commande, ou `null`. */
  dispute: z
    .object({ id: z.uuid(), status: z.enum(['open', 'discussing', 'resolved']) })
    .nullable(),
});
export type Order = z.infer<typeof OrderSchema>;

/** `GET /commandes` — les plus récentes d'abord. */
export const OrderListSchema = z.object({ items: z.array(OrderSchema) });
export type OrderList = z.infer<typeof OrderListSchema>;

/**
 * F3.9 — `GET /boutique/commandes` : les commandes payées de la boutique (et
 * leur suite), les plus récentes d'abord ; et ses annulations des 30 derniers
 * jours, pour l'avertissement (F6.2 en fera un score).
 */
export const ShopOrderListSchema = z.object({
  items: z.array(OrderSchema),
  cancelledByShop30d: z.number().int().min(0),
  orders30d: z.number().int().min(0),
});
export type ShopOrderList = z.infer<typeof ShopOrderListSchema>;

// ── F5.1 — le bordereau de préparation ───────────────────────────────────────

/**
 * F5.1 — ce que la boutique recopie sur le colis. **L'adresse complète
 * n'apparaît qu'ici** (R-L8, RB8) : jamais dans une vue partageable.
 */
export const PackingSlipSchema = z.object({
  orderId: z.uuid(),
  number: z.string().min(1),
  status: z.enum(ORDER_STATUSES),
  recipient: z.object({
    firstName: z.string().nullable(),
    /** Le numéro du destinataire (adresse), sinon celui du compte ; `null` si aucun. */
    phone: z.string().nullable(),
    /** Vérifié par SMS (F0.16) — change la lecture d'un litige. */
    phoneVerified: z.boolean(),
  }),
  address: z
    .object({
      label: z.string(),
      neighborhood: z.string(),
      landmarks: z.string().nullable(),
    })
    .nullable(),
  lines: z.array(
    z.object({
      name: z.string(),
      size: z.string(),
      color: z.string(),
      quantity: z.number().int().min(1),
    }),
  ),
  /** Le nombre de pièces à mettre dans le colis. */
  pieces: z.number().int().min(1),
  buyerNote: z.string().nullable(),
  shippingMethod: z.enum(SHIPPING_METHODS).nullable(),
  /** F5.11 (RF-7) — le point de remise convenu ; `null` tant que rien n'est convenu. */
  handover: z
    .object({
      location: z.string(),
      time: z.iso.datetime({ offset: true }),
    })
    .nullable(),
});
export type PackingSlip = z.infer<typeof PackingSlipSchema>;

// ── F5.11 — le fil de remise ─────────────────────────────────────────────────

/** RF-3 — le lieu : texte libre, sans autocomplétion (R-L2). */
export const HANDOVER_LOCATION_MAX = 200;
/** RF-5 — un message. */
export const HANDOVER_MESSAGE_MAX = 500;
/** RF-3 — un moment proposé : dans le futur, à 60 jours au plus. */
export const HANDOVER_HORIZON_DAYS = 60;

/**
 * F5.11 — le fil, **vu par qui le lit** (D4) : `mine`, `proposedByMe`, le nom
 * de l'autre partie. Aucun identifiant de compte n'en sort.
 */
export const HandoverThreadSchema = z.object({
  orderId: z.uuid(),
  number: z.string().min(1),
  /** RF-2 — `false` : reçue, annulée ou remboursée, le fil se lit seulement. */
  open: z.boolean(),
  /** La boutique pour l'acheteuse, le prénom de l'acheteuse pour la boutique. */
  counterpart: z.object({ name: z.string().nullable() }),
  point: z
    .object({
      location: z.string(),
      time: z.iso.datetime({ offset: true }),
      proposedByMe: z.boolean(),
      /** RF-4 — à renvoyer avec l'accord : on accepte ce qu'on a lu. */
      proposedAt: z.iso.datetime({ offset: true }),
      agreedAt: z.iso.datetime({ offset: true }).nullable(),
    })
    .nullable(),
  /** Les 100 derniers, du plus ancien au plus récent. */
  messages: z.array(
    z.object({
      id: z.uuid(),
      mine: z.boolean(),
      text: z.string(),
      at: z.iso.datetime({ offset: true }),
    }),
  ),
});
export type HandoverThread = z.infer<typeof HandoverThreadSchema>;

export const HandoverMessageCreateSchema = z.object({
  text: z.string().trim().min(1).max(HANDOVER_MESSAGE_MAX),
});
export type HandoverMessageCreate = z.infer<typeof HandoverMessageCreateSchema>;

/** Le futur et l'horizon se vérifient côté serveur, contre son horloge. */
export const HandoverPointProposeSchema = z.object({
  location: z.string().trim().min(2).max(HANDOVER_LOCATION_MAX),
  time: z.iso.datetime({ offset: true }),
});
export type HandoverPointPropose = z.infer<typeof HandoverPointProposeSchema>;

export const HandoverAgreeSchema = z.object({
  proposedAt: z.iso.datetime({ offset: true }),
});
export type HandoverAgree = z.infer<typeof HandoverAgreeSchema>;

/** « #1042 » — la forme dite et affichée. */
export const formatNumero = (numero: string): string => `#${numero}`;

export const PATHS = {
  commandes: '/commandes',
  commande: (id: string) => `/commandes/${encodeURIComponent(id)}`,
  annuler: (id: string) => `/commandes/${encodeURIComponent(id)}/annuler`,
  boutique: '/boutique/commandes',
  boutiqueCommande: (id: string) => `/boutique/commandes/${encodeURIComponent(id)}`,
  boutiqueAnnuler: (id: string) => `/boutique/commandes/${encodeURIComponent(id)}/annuler`,
  boutiqueStatut: (id: string) => `/boutique/commandes/${encodeURIComponent(id)}/statut`,
  recue: (id: string) => `/commandes/${encodeURIComponent(id)}/recue`,
  bordereau: (id: string) => `/boutique/commandes/${encodeURIComponent(id)}/bordereau`,
  remise: (id: string) => `/commandes/${encodeURIComponent(id)}/remise`,
  remiseMessages: (id: string) => `/commandes/${encodeURIComponent(id)}/remise/messages`,
  remisePoint: (id: string) => `/commandes/${encodeURIComponent(id)}/remise/point`,
  remiseAccord: (id: string) => `/commandes/${encodeURIComponent(id)}/remise/accord`,
} as const;
