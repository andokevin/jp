/**
 * Commande — le verrou partagé (F3.8, F3.9, F5.2, F5.11)
 *
 * Annuler, avancer la livraison, confirmer la réception, écrire dans le fil
 * de remise : **le même verrou de ligne** (`FOR UPDATE` sur `sales_order`),
 * pris avec le filtre de qui agit.
 * Deux gestes simultanés sur une commande passent l'un après l'autre, et le
 * second lit le statut laissé par le premier : une annulation et une
 * expédition ne peuvent pas réussir toutes les deux (RA-5).
 */
import { Prisma } from '../../genere/prisma/client.js';
import type { order as contrat } from '@jp/contracts';

export interface CommandeVerrouillee {
  readonly status: contrat.OrderStatus;
  readonly numero: string;
  readonly buyer_id: string;
  readonly shop_user_id: string;
}

/** Les commandes que la boutique voit : payées et leur suite (RB-4). */
export const VISIBLES_BOUTIQUE = [
  'paid',
  'awaiting_threshold',
  'preparing',
  'shipped',
  'delivered',
  'confirmed',
  'cancelled',
  'refunded',
] as const satisfies readonly contrat.OrderStatus[];

/** Les filtres de `verrouiller` : la commande de l'acheteuse, ou une commande de la boutique. */
export const filtreAcheteuse = (userId: string) => Prisma.sql`o.buyer_id = ${userId}::uuid`;
export const filtreBoutique = (shopId: string) =>
  Prisma.sql`EXISTS (SELECT 1 FROM order_line l
                      WHERE l.order_id = o.id AND l.shop_id = ${shopId}::uuid)`;
/** F5.11 — l'une ou l'autre partie : l'acheteuse, ou la titulaire de la boutique. */
export const filtrePartie = (userId: string) =>
  Prisma.sql`(o.buyer_id = ${userId}::uuid
              OR EXISTS (SELECT 1 FROM order_line l JOIN shop s ON s.id = l.shop_id
                          WHERE l.order_id = o.id AND s.user_id = ${userId}::uuid))`;

/** La commande verrouillée, avec ses deux parties. */
export async function verrouiller(
  tx: Prisma.TransactionClient,
  orderId: string,
  filtre: Prisma.Sql,
): Promise<CommandeVerrouillee | undefined> {
  const [o] = await tx.$queryRaw<CommandeVerrouillee[]>`
    SELECT o.status, o.numero, o.buyer_id,
           (SELECT s.user_id FROM order_line l JOIN shop s ON s.id = l.shop_id
             WHERE l.order_id = o.id LIMIT 1) AS shop_user_id
      FROM sales_order o
     WHERE o.id = ${orderId}::uuid AND ${filtre}
       FOR UPDATE OF o`;
  return o;
}
