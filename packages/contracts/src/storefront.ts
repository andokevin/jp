/**
 * Contrat — la vitrine publique de la boutique (F1.11)
 *
 * Spec : docs/specs/F1.11-vitrine.md. Tout ce qu'une acheteuse — avec ou
 * sans compte — lit d'une boutique : l'en-tête, la grille, les avis, les
 * directs, et la fiche publique d'un article.
 *
 * **Rien de privé** (RV-1) : ni le réservé, ni le statut de vérification
 * (seul le badge, via `ShopSummary`), ni le numéro de mobile money.
 */
import { z } from 'zod';
import { CLOTHING_CONDITIONS, PhotoUploadedSchema, PromoSchema, universeKey } from './article.js';
import { MeasurementsSchema } from './measure.js';
import { pageSchema } from './common.js';
import { ShopPromotionSchema } from './promotion.js';
import { ShippingDelaySchema } from './shipping.js';
import { ShopSummarySchema } from './shop.js';

// ── L'en-tête (RV-2, RV-7) ──────────────────────────────────────────────────

/** D3 — « À propos » : 500 caractères au plus. */
export const SHOP_DESCRIPTION_MAX = 500;

const instant = z.iso.datetime({ offset: true });

export const StorefrontHeaderSchema = z.object({
  boutique: ShopSummarySchema,
  description: z.string().nullable(),
  /** La date d'ouverture (« Sur JP depuis… »). */
  createdAt: instant,
  /** RV-2 — `false` si la boutique est gelée (R-T8) : visible, rien d'achetable. */
  salesOpen: z.boolean(),
  /** RV-7 — `null` tant qu'aucune vente n'est honorée : « Nouvelle boutique », jamais 0. */
  trustScore: z.number().min(0).nullable(),
  salesCount: z.number().int().min(0),
  rating: z.object({
    /** De 1 à 5, une décimale ; `null` sans avis. */
    average: z.number().min(1).max(5).nullable(),
    count: z.number().int().min(0),
  }),
  /** R-Q2 — public. */
  followersCount: z.number().int().min(0),
  /** D6 — en heures ; l'écran l'arrondit en jours (`delaiEnJours`). */
  averageShippingDelayH: z.number().int().min(0).nullable(),
  /** F5.9 (RD-2) — mesuré dès 3 expéditions, sinon déclaré ; `null` : pas encore connu. */
  shippingDelay: ShippingDelaySchema.nullable(),
  /**
   * F1.19 (RC-1, RC-2) — le direct en cours (bandeau, la grille jamais
   * masquée) et le prochain prévu. Défaut : un serveur plus ancien ne
   * l'envoie pas.
   */
  live: z
    .object({
      now: z.object({ id: z.uuid(), title: z.string() }).nullable(),
      next: z.object({ id: z.uuid(), title: z.string(), scheduledStartAt: instant }).nullable(),
    })
    .default({ now: null, next: null }),
});
export type StorefrontHeader = z.infer<typeof StorefrontHeaderSchema>;

// ── La grille (RV-4, RV-8) ──────────────────────────────────────────────────

/** Une vignette. **Jamais l'URL `detail`** (RA-6) : le champ n'existe pas. */
export const StorefrontTileSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  priceAriary: z.number().int(),
  cover: z.object({ thumb: z.url(), list: z.url() }).strict().nullable(),
  soldOut: z.boolean(),
  /** F1.18 (RF-3) — la puce « Mesuré ». */
  measured: z.boolean(),
  /** V2-2 (F1.9) — prix barré et remise ; `priceAriary` reste le prix payé (R-U2). */
  promo: PromoSchema.nullable().default(null),
});
export type StorefrontTile = z.infer<typeof StorefrontTileSchema>;

export const StorefrontTilePageSchema = pageSchema(StorefrontTileSchema);

/** D1 — l'en-tête et la première page, en une réponse. */
export const StorefrontSchema = z.object({
  header: StorefrontHeaderSchema,
  articles: StorefrontTilePageSchema,
  /** V2-10 (F7.22) — les promotions en cours, annoncées en tête de vitrine. */
  promotions: z.array(ShopPromotionSchema).default([]),
});
export type Storefront = z.infer<typeof StorefrontSchema>;

// ── Les onglets ─────────────────────────────────────────────────────────────

export const StorefrontReviewSchema = z.object({
  id: z.uuid(),
  note: z.number().int().min(1).max(5),
  text: z.string().nullable(),
  /** D5 — « Hanta R. », ou `null` (l'écran écrit « Acheteuse JP »). */
  authorName: z.string().nullable(),
  /** La réponse de la boutique, s'il y en a une. */
  reply: z.string().nullable(),
  /** F6.1 — comment taille l'article ; défaut `null` (serveur plus ancien). */
  sizeFit: z.enum(['runs_small', 'true_to_size', 'runs_large']).nullable().default(null),
  createdAt: instant,
});
export type StorefrontReview = z.infer<typeof StorefrontReviewSchema>;

export const StorefrontReviewPageSchema = pageSchema(StorefrontReviewSchema);

export const LIVE_STATUSES = ['scheduled', 'ongoing', 'paused', 'ended'] as const;

export const StorefrontLiveSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  posterUrl: z.url().nullable(),
  status: z.enum(LIVE_STATUSES),
  scheduledStartAt: instant,
  /** Un direct terminé n'est montré que s'il a un replay. */
  hasReplay: z.boolean(),
});
export type StorefrontLive = z.infer<typeof StorefrontLiveSchema>;

/** Les directs à venir ou en cours (10 au plus), puis les passés, paginés. */
export const UPCOMING_LIVES_MAX = 10;
export const StorefrontLivesSchema = z.object({
  upcoming: z.array(StorefrontLiveSchema).max(UPCOMING_LIVES_MAX),
  past: pageSchema(StorefrontLiveSchema),
});
export type StorefrontLives = z.infer<typeof StorefrontLivesSchema>;

// ── La fiche publique (RV-5, RV-6) ──────────────────────────────────────────

export const PublicVariantSchema = z.object({
  id: z.uuid(),
  size: z.string(),
  color: z.string(),
  /** Stock − réservé, jamais négatif. */
  available: z.number().int().min(0),
  /** R-A3 — barrée à l'écran, jamais masquée. */
  soldOut: z.boolean(),
});
export type PublicVariant = z.infer<typeof PublicVariantSchema>;

export const ArticlePublicSchema = z.object({
  id: z.uuid(),
  boutique: ShopSummarySchema,
  name: z.string(),
  description: z.string().nullable(),
  /** R-U2 — le prix payé, promotion comprise. */
  priceAriary: z.number().int(),
  /** V2-2 (F1.9) — le prix barré, la fin et la remise ; `null` hors promotion. */
  promo: PromoSchema.nullable().default(null),
  universeKey,
  categoryId: z.string().nullable(),
  brand: z.string().nullable(),
  material: z.string().nullable(),
  /** F1.18 (RF-1, RF-2) — la comparaison au profil se calcule sur l'appareil (D2). */
  condition: z.enum(CLOTHING_CONDITIONS).nullable(),
  measurements: MeasurementsSchema.nullable(),
  measured: z.boolean(),
  photos: z.array(PhotoUploadedSchema),
  variants: z.array(PublicVariantSchema),
  soldOut: z.boolean(),
  /** En ligne, pas épuisé, boutique non gelée, achat depuis la fiche actif (F1.15). */
  buyable: z.boolean(),
  /** Revue F1.15 — `false` si la boutique est gelée (R-T8) : rien ne s'achète. */
  salesOpen: z.boolean(),
  /** F1.15 (RA-2) — `false` : l'article ne s'achète qu'en direct. */
  directPurchase: z.boolean(),
  /**
   * F1.15 (RA-3) — la boutique peut encaisser (vérifiée, mobile money
   * enregistré). `false` : aucune réservation ne sera acceptée.
   */
  paymentOpen: z.boolean(),
  /** F1.15 (RA-7, F5.9) — affiché avant le bouton ; en heures (F1.11 D6). */
  averageShippingDelayH: z.number().int().min(0).nullable(),
  /** F5.9 (RD-2, RD-3) — mesuré ou déclaré (dit comme tel) ; `null` : pas encore connu. */
  shippingDelay: ShippingDelaySchema.nullable(),
  /** `false` pour un article masqué : joignable par son lien, absent des listes (RE-5). */
  listed: z.boolean(),
  /**
   * V2-12 (F7.24) — la meilleure offre réservée à un palier sur cet article.
   * `eligible` : la personne connectée y a droit, c'est SON prix ; sinon
   * l'offre se montre grisée, avec ce qui manque. `null` : aucune.
   */
  tierOffer: z
    .object({
      priceAriary: z.number().int(),
      tierName: z.string(),
      eligible: z.boolean(),
    })
    .nullable()
    .default(null),
});
export type ArticlePublic = z.infer<typeof ArticlePublicSchema>;

// ── La propriétaire (D3) ────────────────────────────────────────────────────

export const ShopDescriptionSchema = z
  .object({ description: z.string().trim().max(SHOP_DESCRIPTION_MAX).nullable() })
  .strict();
export type ShopDescription = z.infer<typeof ShopDescriptionSchema>;

// ── Présentation ────────────────────────────────────────────────────────────

/** D6 — le délai en heures, en jours pour l'écran : arrondi au-dessus, 1 au moins. */
export function delaiEnJours(heures: number): number {
  return Math.max(1, Math.ceil(heures / 24));
}

/** RV-3 — l'identifiant ou le slug, tel qu'il va dans l'URL. */
export const PATHS = {
  storefront: (ref: string) => `/boutiques/${encodeURIComponent(ref)}/vitrine`,
  articles: (ref: string) => `/boutiques/${encodeURIComponent(ref)}/articles`,
  reviews: (ref: string) => `/boutiques/${encodeURIComponent(ref)}/avis`,
  lives: (ref: string) => `/boutiques/${encodeURIComponent(ref)}/directs`,
  article: (id: string) => `/articles/${encodeURIComponent(id)}`,
  description: '/moi/boutique',
} as const;
