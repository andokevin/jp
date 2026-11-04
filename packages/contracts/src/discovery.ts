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
import { CLOTHING_CONDITIONS } from './article.js';
import { pageSchema } from './common.js';
import { ShopSummarySchema } from './shop.js';
import { StorefrontTileSchema } from './storefront.js';

export const PATHS = { decouverte: '/decouverte' } as const;

/** Les boutiques mises en avant, au plus. */
export const DISCOVERY_SHOPS_MAX = 10;
/** Les vignettes d'aperçu d'une boutique, au plus. */
export const DISCOVERY_SHOP_COVERS_MAX = 3;

// ── V2-1 — la recherche (F8.2), les filtres (F8.3), le tri (F8.4) ──────────

export const DISCOVERY_SORTS = ['recent', 'prix_croissant', 'prix_decroissant'] as const;
export type DiscoverySort = (typeof DISCOVERY_SORTS)[number];

/** Au plus, par liste filtrée (tailles, états). */
export const DISCOVERY_FILTER_MAX = 10;
/** Le texte cherché, au plus. */
export const DISCOVERY_QUERY_MAX = 80;

const ACCENTS = 'àâäáãéèêëíìîïóòôöõúùûüçñ';
const SANS_ACCENTS = 'aaaaaeeeeiiiiooooouuuucn';

/**
 * Les mots cherchés, comme la base les a rangés (`article.search_vector`) :
 * minuscules, sans accents, lettres et chiffres seulement, cinq au plus.
 * « Robe d’été ! » → `['robe', 'd', 'ete']`.
 */
export function motsRecherche(q: string): string[] {
  const bas = [...q.toLowerCase()]
    .map((c) => {
      const i = ACCENTS.indexOf(c);
      return i >= 0 ? SANS_ACCENTS[i] : c;
    })
    .join('');
  return bas
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .slice(0, 5);
}

/** `S,M,L` dans l'adresse → `['S', 'M', 'L']` ; les vides sont ignorés. */
const decouper = (s: string) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

const listeTailles = z
  .string()
  .max(200)
  .transform(decouper)
  .pipe(z.array(z.string().min(1).max(20)).max(DISCOVERY_FILTER_MAX))
  .optional();

const listeEtats = z
  .string()
  .max(200)
  .transform(decouper)
  .pipe(z.array(z.enum(CLOTHING_CONDITIONS)).max(DISCOVERY_FILTER_MAX))
  .optional();

export const DiscoveryQuerySchema = z
  .object({
    /** Une catégorie (de premier niveau ou feuille) : ses articles et ceux de ses filles. */
    categorie: z.uuid().optional(),
    /** V2-1 — le texte : nom, marque, description ; chaque mot doit y être (début de mot). */
    q: z.string().trim().max(DISCOVERY_QUERY_MAX).optional(),
    /** Au moins une de ces tailles disponible. */
    tailles: listeTailles,
    prixMin: z.coerce.number().int().min(0).optional(),
    prixMax: z.coerce.number().int().min(0).optional(),
    /** L'état du vêtement (F1.18). */
    etats: listeEtats,
    tri: z.enum(DISCOVERY_SORTS).default('recent'),
    curseur: z.string().min(1).optional(),
    taille: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict()
  .refine((x) => x.prixMin === undefined || x.prixMax === undefined || x.prixMin <= x.prixMax, {
    path: ['prixMax'],
    message: 'prix_min_superieur',
  });
export type DiscoveryQuery = z.output<typeof DiscoveryQuerySchema>;

/** Un filtre est-il posé (hors catégorie) ? Les résultats sont alors comptés. */
export function estFiltree(q: DiscoveryQuery): boolean {
  return Boolean(
    (q.q && motsRecherche(q.q).length > 0) ||
    q.tailles?.length ||
    q.etats?.length ||
    q.prixMin !== undefined ||
    q.prixMax !== undefined,
  );
}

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
  /** V2-1 — les tailles disponibles (pour la feuille « Filtres ») ; première page seulement. */
  sizes: z.array(z.string()).default([]),
  /** V2-1 — le nombre de résultats, si un filtre est posé ; `null` sinon (et sur les pages suivantes). */
  count: z.number().int().min(0).nullable().default(null),
});
export type Discovery = z.infer<typeof DiscoverySchema>;
