/**
 * Contrat — la découverte (F8.1 et F8.7, version pilote ; revue UX, lot B)
 *
 * `GET /decouverte` — public, sans compte : ce que l'accueil montre à qui
 * ouvre l'application. Trois blocs, du plus large au plus précis :
 *
 *   1. les boutiques **vérifiées** qui ont quelque chose en ligne — la promesse
 *      « vous savez à qui vous payez » commence ici : une boutique non vérifiée
 *      n'est jamais mise en avant ;
 *   2. les catégories de premier niveau qui ont des articles disponibles ;
 *   3. les nouveautés disponibles (en ligne, en stock), les plus récentes
 *      d'abord, paginées, filtrables par catégorie (la catégorie et ses
 *      sous-catégories).
 *
 * Les directs (F8.1 complet), la recherche (F8.2), les filtres (F8.3) et le
 * tri (F8.4) viendront sur cette même adresse.
 */
import { z } from 'zod';
import { pageSchema } from './common.js';
import { ShopSummarySchema } from './shop.js';
import { StorefrontTileSchema } from './storefront.js';

export const PATHS = { decouverte: '/decouverte' } as const;

/** Les boutiques mises en avant, au plus. */
export const DISCOVERY_SHOPS_MAX = 10;
/** Les vignettes d'aperçu d'une boutique, au plus. */
export const DISCOVERY_SHOP_COVERS_MAX = 3;

export const DiscoveryQuerySchema = z
  .object({
    /** Une catégorie (de premier niveau ou feuille) : ses articles et ceux de ses filles. */
    categorie: z.uuid().optional(),
    curseur: z.string().min(1).optional(),
    taille: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
export type DiscoveryQuery = z.infer<typeof DiscoveryQuerySchema>;

export const DiscoveryShopSchema = z.object({
  boutique: ShopSummarySchema,
  /** Les articles disponibles de la boutique. */
  articleCount: z.number().int().min(1),
  /** Les dernières vignettes, pour reconnaître la boutique d'un coup d'œil. */
  covers: z.array(z.url()).max(DISCOVERY_SHOP_COVERS_MAX),
});
export type DiscoveryShop = z.infer<typeof DiscoveryShopSchema>;

export const DiscoveryCategorySchema = z.object({
  id: z.uuid(),
  fr: z.string(),
  mg: z.string(),
  articleCount: z.number().int().min(1),
});
export type DiscoveryCategory = z.infer<typeof DiscoveryCategorySchema>;

/** Une vignette de la vitrine, avec la boutique qui la vend. */
export const DiscoveryTileSchema = StorefrontTileSchema.extend({ boutique: ShopSummarySchema });
export type DiscoveryTile = z.infer<typeof DiscoveryTileSchema>;

export const DiscoverySchema = z.object({
  boutiques: z.array(DiscoveryShopSchema).max(DISCOVERY_SHOPS_MAX),
  categories: z.array(DiscoveryCategorySchema),
  nouveautes: pageSchema(DiscoveryTileSchema),
});
export type Discovery = z.infer<typeof DiscoverySchema>;
