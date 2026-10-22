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

export const PATHS = {
  paiement: (orderId: string) => `/commandes/${encodeURIComponent(orderId)}/paiement`,
  /** Appelée par Papi depuis Internet : publique, protégée par jeton et relecture. */
  notificationPapi: '/paiements/papi/notification',
} as const;
