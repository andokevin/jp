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

// ── Lot R — les retraits demandés par la boutique ──────────────────────────

/**
 * `requested` : demandé, montant bloqué ; `paid` : versé (référence du
 * virement) ; `refused` : refusé (motif), le montant redevient disponible.
 */
export const WITHDRAWAL_STATUSES = ['requested', 'paid', 'refused'] as const;
export type WithdrawalStatus = (typeof WITHDRAWAL_STATUSES)[number];

/** Le plancher absolu, sous le paramètre `retrait_minimum_ar` (5 000 par défaut). */
export const WITHDRAWAL_AMOUNT_MAX = 50_000_000;

/** `POST /boutique/retraits` — le montant ; la destination est le numéro vérifié (DP-16). */
export const WithdrawalCreateSchema = z
  .object({ amountAriary: z.number().int().min(1).max(WITHDRAWAL_AMOUNT_MAX) })
  .strict();
export type WithdrawalCreate = z.infer<typeof WithdrawalCreateSchema>;

export const WithdrawalSchema = z.object({
  id: z.uuid(),
  amountAriary: z.number().int().min(1),
  status: z.enum(WITHDRAWAL_STATUSES),
  /** Le numéro de destination, masqué (« 034 •• ••• 67 ») : l'écran ne montre jamais le numéro entier. */
  destination: z.string(),
  /** La référence du virement, une fois versé. */
  reference: z.string().nullable(),
  /** Le motif, s'il est refusé. */
  refusedReason: z.string().nullable(),
  requestedAt: z.iso.datetime({ offset: true }),
  /** Versé ou refusé. */
  closedAt: z.iso.datetime({ offset: true }).nullable(),
});
export type Withdrawal = z.infer<typeof WithdrawalSchema>;

/**
 * Ce que l'écran « Retirer » doit savoir. Défauts : un serveur plus ancien
 * n'envoie pas ces champs, et l'écran n'affiche alors pas le bouton.
 */
export const WithdrawalRulesSchema = z.object({
  /** Le minimum d'un retrait, en ariary. */
  minimumAriary: z.number().int().min(1),
  /** Le délai annoncé pour le versement, en heures. */
  delayHours: z.number().int().min(1),
  /** `false` : la boutique ne peut pas retirer (non vérifiée, sans numéro). */
  allowed: z.boolean(),
  /** Le numéro de destination, masqué ; `null` sans numéro vérifié. */
  destination: z.string().nullable(),
});
export type WithdrawalRules = z.infer<typeof WithdrawalRulesSchema>;

/** `GET /boutique/retraits` — les règles, et les retraits du plus récent au plus ancien. */
export const WithdrawalListSchema = z.object({
  rules: WithdrawalRulesSchema,
  /** Le retrait en cours, s'il y en a un : au plus un à la fois. */
  pending: WithdrawalSchema.nullable(),
  items: z.array(WithdrawalSchema),
});
export type WithdrawalList = z.infer<typeof WithdrawalListSchema>;

/** Le numéro masqué : les trois premiers chiffres et les deux derniers (« 034 •• ••• 67 »). */
export function masquerNumero(msisdn: string): string {
  const chiffres = msisdn.replace(/\D/g, '');
  const local = chiffres.startsWith('261') ? `0${chiffres.slice(3)}` : chiffres;
  if (local.length < 6) return '•••';
  return `${local.slice(0, 3)} •• ••• ${local.slice(-2)}`;
}

export const PATHS = {
  argent: '/boutique/argent',
  /** Lot R — demander un retrait, lister les siens. */
  retraits: '/boutique/retraits',
  paiement: (orderId: string) => `/commandes/${encodeURIComponent(orderId)}/paiement`,
  /** Appelée par Papi depuis Internet : publique, protégée par jeton et relecture. */
  notificationPapi: '/paiements/papi/notification',
} as const;
