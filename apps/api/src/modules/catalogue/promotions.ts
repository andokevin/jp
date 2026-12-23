/**
 * V2-2 — la promotion portée par un article (F1.9, R-U2, R-U9, R-U11)
 *
 * `price_ariary` est TOUJOURS le prix payé : pendant une promotion, il porte
 * le prix promotionnel, et `original_price_ariary` le prix d'avant. Le
 * panier, la commande, la recherche et le tri n'ont donc rien à savoir.
 *
 * La fin : le travailleur `fin-promotions` remet le prix d'avant chaque
 * minute (`terminerEchues`). Entre la fin et son passage, `promoDe` ne
 * montre plus de prix barré : l'écran affiche le prix seul, qui est bien
 * celui qu'on paierait — jamais un prix barré périmé.
 */
import { article as contrat } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';

/** Les trois colonnes qui disent le prix d'un article. */
export interface ColonnesPrix {
  readonly priceAriary: number;
  readonly originalPriceAriary: number | null;
  readonly promoEndsAt: Date | null;
}

/**
 * La promotion à afficher, ou `null` : aucune, ou finie (en attente du
 * balayage). La remise est calculée ici, en entiers (R-U9) ; l'écran ne
 * la recalcule pas.
 */
export function promoDe(l: ColonnesPrix, maintenant: Date = new Date()): contrat.Promo | null {
  if (l.originalPriceAriary === null || l.promoEndsAt === null) return null;
  if (l.promoEndsAt.getTime() <= maintenant.getTime()) return null;
  const percent = contrat.remisePourcent(l.originalPriceAriary, l.priceAriary);
  if (percent < 1) return null;
  return {
    originalPriceAriary: l.originalPriceAriary,
    endsAt: l.promoEndsAt.toISOString(),
    percent: Math.min(99, percent),
  };
}

/**
 * R-U11 — remet le prix d'avant sur chaque promotion finie, en une
 * instruction : l'index partiel `article_fin_promo` ne lit que les articles
 * en promotion. Rend le nombre d'articles revenus à leur prix.
 */
export async function terminerEchues(
  db: PrismaClient,
  maintenant: Date = new Date(),
): Promise<number> {
  return db.$executeRaw`
    UPDATE article
       SET price_ariary = original_price_ariary,
           original_price_ariary = NULL,
           promo_ends_at = NULL,
           promotion_id = NULL,
           updated_at = now()
     WHERE promo_ends_at IS NOT NULL AND promo_ends_at <= ${maintenant}`;
}
