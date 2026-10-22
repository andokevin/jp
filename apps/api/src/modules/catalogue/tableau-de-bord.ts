/**
 * Catalogue — le tableau de bord de la propriétaire (F1.19, RC-4, D2, D3)
 *
 * Le chiffre des 30 derniers jours par origine, calculé à la lecture.
 */
import { dashboard as contrat } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';

/**
 * RC-4 — les statuts qui comptent comme vendus : payés ou au-delà. Revue :
 * comparés en `order_status[]` — Postgres refuse une valeur mal écrite, au
 * lieu de ne rien compter en silence.
 */
export const STATUTS_VENDUS = [
  'paid',
  'awaiting_threshold',
  'preparing',
  'shipped',
  'delivered',
  'confirmed',
] as const;

/**
 * RC-4, D2 — une requête agrégée : les lignes de la boutique (index
 * `(shop_id, created_at)` — la période se compte à la DATE DE COMMANDE), leurs commandes vendues, groupées par origine.
 * Le chiffre d'une ligne : prix × quantité − remise de ligne. La somme en
 * `bigint` — revue : le produit aussi, `int4` débordait au-delà de 2³¹ Ar
 * sur une ligne — puis en nombre : 30 jours de ventes d'une boutique tiennent
 * largement dans un entier JavaScript exact (2⁵³).
 */
export async function lire(
  db: PrismaClient,
  shopId: string,
  maintenant: Date = new Date(),
): Promise<contrat.TableauDeBord> {
  const depuis = new Date(maintenant.getTime() - contrat.PERIODE_JOURS * 86_400_000);
  const lignes = await db.$queryRaw<{ origin: string; orders: number; revenue: bigint }[]>`
    SELECT o.origin::text AS origin,
           count(DISTINCT o.id)::int AS orders,
           coalesce(sum(l.unit_price::bigint * l.quantity - l.line_discount), 0)::bigint AS revenue
      FROM order_line l
      JOIN sales_order o ON o.id = l.order_id
     WHERE l.shop_id = ${shopId}::uuid
       AND l.created_at >= ${depuis}
       AND o.status = ANY(${[...STATUTS_VENDUS]}::order_status[])
     GROUP BY o.origin`;
  const origines = contrat.completerOrigines(
    lignes
      .filter((l): l is typeof l & { origin: contrat.SaleOrigin } =>
        (contrat.SALE_ORIGINS as readonly string[]).includes(l.origin),
      )
      .map((l) => ({
        origin: l.origin,
        orders: l.orders,
        revenueAriary: Number(l.revenue),
      })),
  );
  return {
    periodeJours: contrat.PERIODE_JOURS,
    origines: [...origines],
    total: {
      orders: origines.reduce((s, o) => s + o.orders, 0),
      revenueAriary: origines.reduce((s, o) => s + o.revenueAriary, 0),
    },
    partHorsDirectPourMille: contrat.partHorsDirect(origines),
  };
}
