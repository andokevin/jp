/**
 * Contrat — le fil « Abonnements » (V2-5 : F7.17, R-Q5)
 *
 * Ce que publient les boutiques suivies : directs en cours et à venir,
 * **nouveautés** regroupées par boutique et par jour (« 12 nouveautés chez
 * Miora » : une carte, pas douze), promotions en cours. Chaque carte mène à
 * quelque chose d'achetable. Fil vide sur 7 jours : des **suggestions**,
 * rendues À PART et dites comme telles — jamais déguisées en abonnements.
 */
import { z } from 'zod';
import { DiscoveryTileSchema } from './discovery.js';
import { ShopSummarySchema } from './shop.js';
import { LIVE_STATUSES, StorefrontTileSchema } from './storefront.js';

export const DOMAINE = 'fil' as const;

/** La fenêtre du fil : ce qui a eu lieu ces 7 derniers jours (et les directs à venir sur 7 jours). */
export const FEED_JOURS = 7;
/** Au plus tant de cartes. */
export const FEED_MAX = 40;
/** Une carte « nouveautés » montre au plus tant d'articles ; le compte dit le reste. */
export const NOUVEAUTES_PAR_CARTE = 6;
/** Les suggestions d'un fil vide. */
export const SUGGESTIONS_MAX = 10;

const instant = z.iso.datetime({ offset: true });

export const FeedLiveItemSchema = z.object({
  type: z.literal('direct'),
  at: instant,
  boutique: ShopSummarySchema,
  direct: z.object({
    id: z.uuid(),
    title: z.string(),
    status: z.enum(LIVE_STATUSES),
    scheduledStartAt: instant,
  }),
});

export const FeedNewItemSchema = z.object({
  type: z.literal('nouveautes'),
  /** La plus récente mise en ligne du groupe. */
  at: instant,
  boutique: ShopSummarySchema,
  /** Le jour, à l'heure de Madagascar : `2026-11-07`. */
  jour: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  count: z.number().int().min(1),
  articles: z.array(StorefrontTileSchema).max(NOUVEAUTES_PAR_CARTE),
});

export const FeedPromoItemSchema = z.object({
  type: z.literal('promo'),
  at: instant,
  boutique: ShopSummarySchema,
  article: StorefrontTileSchema,
});

export const FeedItemSchema = z.discriminatedUnion('type', [
  FeedLiveItemSchema,
  FeedNewItemSchema,
  FeedPromoItemSchema,
]);
export type FeedItem = z.infer<typeof FeedItemSchema>;

/** `GET /moi/fil`. */
export const FeedSchema = z.object({
  /** Le nombre de boutiques suivies (0 : l'écran invite à en suivre). */
  following: z.number().int().min(0),
  elements: z.array(FeedItemSchema).max(FEED_MAX),
  /** Non vide seulement quand `elements` l'est : des suggestions, nommées comme telles. */
  suggestions: z.array(DiscoveryTileSchema).max(SUGGESTIONS_MAX),
});
export type Feed = z.infer<typeof FeedSchema>;

export const PATHS = { fil: '/moi/fil' } as const;
