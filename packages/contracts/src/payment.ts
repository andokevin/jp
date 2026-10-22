/**
 * Contrat — paiement
 *
 * Schémas Zod du domaine. **Le serveur valide avec, les clients infèrent
 * leurs types depuis.** Un changement ici doit casser le typage des
 * clients : c’est la preuve que le contrat est réellement partagé.
 *
 * F4.1 — spec : docs/specs/F4.1-paiement.md. Le paiement d'une commande passe
 * par la page sécurisée de Papi (MVola, Orange Money, Airtel Money, carte).
 * **v1 : l'argent arrive sur le compte de JP** (DP-07 amendé), qui reverse
 * ensuite à la boutique. L'écran ne dit jamais « vous payez directement la
 * boutique » ni « votre argent est gardé par JP ».
 */
import { z } from 'zod';
import { ORDER_STATUSES } from './order.js';

export const DOMAINE = 'paiement' as const;

/** Les états d'une tentative de paiement (`payment_status`). */
export const PAYMENT_STATUSES = [
  'initiated',
  'awaiting_operator',
  'confirmed',
  'failed',
  'expired',
  'refunded',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Les moyens, tels que la base les nomme (`payment_method`). */
export const PAYMENT_METHODS = ['mvola', 'orange', 'airtel', 'card'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/**
 * `POST /commandes/:id/paiement` (le lien à ouvrir) et `GET` (relu chez le
 * prestataire). `paymentUrl` : l'adresse de la page de paiement tant que le
 * lien vit ; `null` une fois payé, expiré ou échoué.
 */
export const PaymentViewSchema = z.object({
  paymentId: z.uuid(),
  status: z.enum(PAYMENT_STATUSES),
  orderStatus: z.enum(ORDER_STATUSES),
  amountAriary: z.number().int().min(1),
  paymentUrl: z.url().nullable(),
  expiresAt: z.iso.datetime({ offset: true }).nullable(),
  method: z.enum(PAYMENT_METHODS).nullable(),
  /** Le motif d'un refus, tel que le prestataire l'écrit (« Solde insuffisant »). */
  message: z.string().nullable(),
});
export type PaymentView = z.infer<typeof PaymentViewSchema>;

/** Le paiement est-il fini, dans un sens ou dans l'autre ? */
export const estFinal = (s: PaymentStatus): boolean =>
  s === 'confirmed' || s === 'failed' || s === 'expired' || s === 'refunded';

// ── Lot MVP 6 — ce que JP doit à la boutique (DP-07 amendé, compte unique) ────

/** Les mouvements du compte de la boutique, tels qu'elle les lit. */
export const SHOP_MOVEMENT_KINDS = ['sale', 'cancellation', 'payout', 'other'] as const;
export type ShopMovementKind = (typeof SHOP_MOVEMENT_KINDS)[number];

/**
 * `GET /boutique/argent` — en v1, l'argent arrive sur le compte de JP, qui le
 * reverse : la boutique voit **ce que JP lui doit**, en entiers d'ariary.
 */
export const ShopMoneySchema = z.object({
  /** Commandes reçues, sans signalement ouvert, moins ce qui est déjà versé. */
  availableAriary: z.number().int(),
  /** Commandes payées pas encore reçues, ou reçues avec un signalement ouvert. */
  pendingAriary: z.number().int(),
  /** Tout ce que JP a déjà versé. */
  paidOutAriary: z.number().int().min(0),
  /** Les 50 derniers mouvements, du plus récent au plus ancien. */
  movements: z.array(
    z.object({
      id: z.uuid(),
      kind: z.enum(SHOP_MOVEMENT_KINDS),
      /** Signé : positif pour une vente, négatif pour une annulation ou un versement. */
      amountAriary: z.number().int(),
      orderNumber: z.string().nullable(),
      /** La référence du virement mobile money, pour un versement. */
      reference: z.string().nullable(),
      at: z.iso.datetime({ offset: true }),
    }),
  ),
});
export type ShopMoney = z.infer<typeof ShopMoneySchema>;

export const PATHS = {
  argent: '/boutique/argent',
  paiement: (orderId: string) => `/commandes/${encodeURIComponent(orderId)}/paiement`,
  /** Appelée par Papi depuis Internet : publique, protégée par jeton et relecture. */
  notificationPapi: '/paiements/papi/notification',
} as const;
