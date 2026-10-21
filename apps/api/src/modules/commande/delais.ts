/**
 * Commande — le délai d'expédition mesuré de chaque boutique (F5.9)
 *
 * Spec : docs/specs/F5.9-delai-avant-achat.md (RD-1, D1). **Une seule requête**,
 * lancée chaque nuit : pour chaque boutique, la moyenne de l'écart
 * _payée → déclarée « Expédiée »_ sur ses 30 dernières expéditions des 180
 * derniers jours, en heures arrondies au-dessus, et leur nombre. Sous 3
 * expéditions, pas de moyenne (`NULL`) : la fiche affiche le délai déclaré.
 *
 * Rejouée, elle écrit la même chose : seules les lignes qui changent sont
 * touchées.
 */
import { shipping } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';

const FENETRE_JOURS = 180;
const DERNIERES = 30;

/** Recalcule `average_shipping_delay` et `shipping_delay_sample` ; rend le nombre de boutiques modifiées. */
export async function recalculerDelais(
  db: PrismaClient,
  maintenant: Date = new Date(),
): Promise<number> {
  const depuis = new Date(maintenant.getTime() - FENETRE_JOURS * 86_400_000);
  return db.$executeRaw`
    WITH expeditions AS (
      SELECT s.shop_id,
             GREATEST(EXTRACT(EPOCH FROM (e.occurred_at - p.paye)) / 3600.0, 0) AS heures,
             row_number() OVER (PARTITION BY s.shop_id ORDER BY e.occurred_at DESC) AS rang
        FROM shipment s
        JOIN shipment_event e ON e.shipment_id = s.id AND e.status = 'shipped'
        JOIN LATERAL (SELECT min(pa.updated_at) AS paye
                        FROM payment pa
                       WHERE pa.order_id = s.order_id AND pa.status = 'confirmed') p
          ON p.paye IS NOT NULL
       WHERE e.occurred_at >= ${depuis} AND e.occurred_at <= ${maintenant}
    ),
    mesures AS (
      SELECT shop_id, CEIL(AVG(heures))::int AS heures, COUNT(*)::int AS n
        FROM expeditions
       WHERE rang <= ${DERNIERES}
       GROUP BY shop_id
    ),
    cible AS (
      SELECT x.id,
             COALESCE(m.n, 0) AS n,
             CASE WHEN COALESCE(m.n, 0) >= ${shipping.SHIPPING_DELAY_MIN_SAMPLE}
                  THEN m.heures END AS heures
        FROM shop x
        LEFT JOIN mesures m ON m.shop_id = x.id
    )
    UPDATE shop
       SET shipping_delay_sample = c.n,
           average_shipping_delay = c.heures
      FROM cible c
     WHERE shop.id = c.id
       AND (shop.shipping_delay_sample IS DISTINCT FROM c.n
            OR shop.average_shipping_delay IS DISTINCT FROM c.heures)`;
}
