/**
 * Contrat — la boîte de notifications (lot MVP 3, F13.3)
 *
 * Spec : docs/specs/F13.3-notifications.md. Les modules écrivent une ligne
 * `notification` (canal `in_app`) à chaque événement ; la boîte la rend lisible,
 * et la cible dit où l'appui mène — **calculée par le serveur**, qui sait si le
 * lecteur est l'acheteuse ou la boutique de la commande.
 */
import { z } from 'zod';

export const DOMAINE = 'notification' as const;

/** Les écrans qu'une notification peut ouvrir. */
export const CIBLES = ['commande', 'commandeRecue', 'remise', 'remiseBoutique', 'article'] as const;
export type Cible = (typeof CIBLES)[number];

export const NotificationItemSchema = z.object({
  id: z.uuid(),
  /** `commande.payee`, `remise.message`… — pour l'icône. */
  type: z.string(),
  title: z.string(),
  body: z.string(),
  at: z.iso.datetime({ offset: true }),
  read: z.boolean(),
  /** Où l'appui mène ; `null` : nulle part. */
  target: z.object({ kind: z.enum(CIBLES), id: z.uuid() }).nullable(),
});
export type NotificationItem = z.infer<typeof NotificationItemSchema>;

/** `GET /notifications` — les 50 plus récentes, et le compte des non lues. */
export const NotificationListSchema = z.object({
  items: z.array(NotificationItemSchema),
  unread: z.number().int().min(0),
});
export type NotificationList = z.infer<typeof NotificationListSchema>;

/** `POST /notifications/lues` — les identifiants lus ; absent : toutes. */
export const NotificationsReadSchema = z
  .object({ ids: z.array(z.uuid()).min(1).max(100).optional() })
  .strict();
export type NotificationsRead = z.infer<typeof NotificationsReadSchema>;

/** Au plus tant de notifications rendues. */
export const NOTIFICATIONS_MAX = 50;

export const PATHS = {
  liste: '/notifications',
  lues: '/notifications/lues',
} as const;
