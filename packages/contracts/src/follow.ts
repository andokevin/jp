/**
 * Contrat — suivre une boutique (V2-3 : F7.1, F7.15, F7.23)
 *
 * Un appui, aucune confirmation (R-Q1). Le nombre d'abonnés est public
 * (R-Q2) ; la liste des abonnés, réservée à la boutique, ne porte **jamais**
 * ni adresse électronique ni numéro (R-Q3). Les promotions se coupent par
 * boutique, sans se désabonner (R-Q6).
 */
import { z } from 'zod';
import { pageSchema } from './common.js';
import { ShopSummarySchema } from './shop.js';

export const DOMAINE = 'abonnement' as const;

/** L'état vu par l'abonnée — la réponse de toutes les écritures. */
export const FollowStateSchema = z.object({
  following: z.boolean(),
  /** R-Q6 — les notifications de promotion de CETTE boutique. */
  promoNotifications: z.boolean(),
  /** R-Q2 — le compteur public, à jour de l'écriture. */
  followersCount: z.number().int().min(0),
});
export type FollowState = z.infer<typeof FollowStateSchema>;

/** `PATCH /moi/abonnements/:ref` — le seul réglage d'un abonnement. */
export const FollowPrefsSchema = z.object({ promoNotifications: z.boolean() }).strict();
export type FollowPrefs = z.infer<typeof FollowPrefsSchema>;

/** Une boutique suivie, dans « Mes abonnements ». */
export const FollowedShopSchema = z.object({
  boutique: ShopSummarySchema,
  followersCount: z.number().int().min(0),
  promoNotifications: z.boolean(),
  since: z.iso.datetime({ offset: true }),
  /** Les articles mis en ligne ces 7 derniers jours : « 3 nouveautés cette semaine ». */
  newArticles: z.number().int().min(0),
});
export type FollowedShop = z.infer<typeof FollowedShopSchema>;

export const FollowedShopPageSchema = pageSchema(FollowedShopSchema);
export type FollowedShopPage = z.infer<typeof FollowedShopPageSchema>;

/**
 * Une abonnée vue par la boutique : un prénom et une date, rien d'autre.
 * `.strict()` : une clé de plus (courriel, numéro) casse la lecture (R-Q3).
 */
export const FollowerSchema = z
  .object({
    firstName: z.string().nullable(),
    since: z.iso.datetime({ offset: true }),
  })
  .strict();
export type Follower = z.infer<typeof FollowerSchema>;

/** `GET /boutique/abonnes` — le compteur, les 30 derniers jours, une page de la liste. */
export const FollowersSchema = pageSchema(FollowerSchema).extend({
  count: z.number().int().min(0),
  /** Les nouvelles abonnées des 30 derniers jours. */
  new30d: z.number().int().min(0),
});
export type Followers = z.infer<typeof FollowersSchema>;

/** Une boutique en vue (`ref` : identifiant ou slug, comme la vitrine). */
export const PATHS = {
  abonnements: '/moi/abonnements',
  abonnement: (ref: string = ':ref') =>
    `/moi/abonnements/${ref === ':ref' ? ref : encodeURIComponent(ref)}`,
  abonnes: '/boutique/abonnes',
} as const;
