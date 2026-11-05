/**
 * Contrat — le direct, sans la vidéo (V2-4a : F2.1, F2.3, F2.4, F2.6, F2.10,
 * F2.11, F2.15)
 *
 * Le direct est une machine à états : `scheduled → ongoing ⇄ paused → ended`.
 * La vidéo passe par une interface (`PrestataireVideo`, côté serveur) dont la
 * première implémentation est factice : tout le reste — l'article à l'écran,
 * « Je prends », la file, le chat, le bilan — fonctionne sans elle.
 *
 * « Je prends » en direct n'a PAS de route ici : c'est la réservation de
 * F1.10 (`POST /reservations`, `origin: 'direct'`, `liveStreamId`), la même
 * file, le même minuteur.
 */
import { z } from 'zod';
import { PromoSchema } from './article.js';
import { pageSchema } from './common.js';
import { ShopSummarySchema } from './shop.js';
import { LIVE_STATUSES, PublicVariantSchema } from './storefront.js';

export const DOMAINE = 'direct' as const;

export const LIVE_TITLE_MAX = 80;
/** F2.3 — les articles préparés pour une soirée. */
export const LIVE_ARTICLES_MAX = 50;
/** F2.1 — un direct se planifie au plus trente jours à l'avance. */
export const LIVE_PLANIF_MAX_JOURS = 30;
/** F2.10 — un message de chat : court, lu en passant. */
export const LIVE_MESSAGE_MAX = 200;
/** Au plus tant de messages par lecture. */
export const LIVE_MESSAGES_PAGE = 50;
/** L'écran du direct se relit à ce rythme (secondes). */
export const LIVE_RELECTURE_S = 3;

const instant = z.iso.datetime({ offset: true });

const listeArticles = z
  .array(z.uuid())
  .max(LIVE_ARTICLES_MAX)
  .refine((ids) => new Set(ids).size === ids.length, { message: 'doublon' });

/**
 * R-X1, US-VENTE-07 — un numéro de téléphone dans un message invite à sortir
 * de la plateforme : refusé, avec la raison. Huit chiffres ou plus, séparés
 * ou non par des espaces, points, tirets.
 */
export function contientCoordonnees(texte: string): boolean {
  return /(?:\+?\d[\s.\-/]*){8,}/.test(texte);
}

// ── Écritures de la boutique ────────────────────────────────────────────────

/** `POST /boutique/directs` — F2.1 : sans date, il commence maintenant. */
export const LiveCreateSchema = z
  .object({
    title: z.string().trim().min(1).max(LIVE_TITLE_MAX),
    scheduledStartAt: instant.optional(),
    articleIds: listeArticles.default([]),
  })
  .strict();
export type LiveCreate = z.infer<typeof LiveCreateSchema>;

/** `PUT /boutique/directs/:id/articles` — la liste préparée, dans l'ordre. */
export const LiveArticlesSchema = z.object({ articleIds: listeArticles }).strict();
export type LiveArticles = z.infer<typeof LiveArticlesSchema>;

/** `PUT /boutique/directs/:id/a-lecran` — F2.4 : l'article montré ; `null` : aucun. */
export const LiveOnscreenSchema = z.object({ articleId: z.uuid().nullable() }).strict();
export type LiveOnscreen = z.infer<typeof LiveOnscreenSchema>;

/** `PATCH /boutique/directs/:id/messages/:messageId` — F2.11 : masquer ou rétablir. */
export const LiveMessageModerationSchema = z.object({ hidden: z.boolean() }).strict();
export type LiveMessageModeration = z.infer<typeof LiveMessageModerationSchema>;

/** `POST /directs/:id/messages` — F2.10. */
export const LiveMessageCreateSchema = z
  .object({
    text: z
      .string()
      .trim()
      .min(1)
      .max(LIVE_MESSAGE_MAX)
      .refine((t) => !contientCoordonnees(t), { message: 'coordonnees' }),
  })
  .strict();
export type LiveMessageCreate = z.infer<typeof LiveMessageCreateSchema>;

// ── Lectures ───────────────────────────────────────────────────────────────

/** Un article préparé pour le direct, avec son disponible à l'instant. */
export const LiveArticleSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  priceAriary: z.number().int(),
  promo: PromoSchema.nullable(),
  thumb: z.string().nullable(),
  available: z.number().int().min(0),
  soldOut: z.boolean(),
  /** F2.16 — la première mise à l'écran ; `null` : jamais montré. */
  onscreenAt: instant.nullable(),
});
export type LiveArticle = z.infer<typeof LiveArticleSchema>;

/** F2.15 — le bilan, posé à l'arrêt. `unsold` : montrés, jamais pris (souvent un prix trop haut). */
export const LiveReportSchema = z.object({
  durationS: z.number().int().min(0),
  soldCount: z.number().int().min(0),
  revenue: z.number().int().min(0),
  expiredCount: z.number().int().min(0),
  unsold: z.array(z.object({ id: z.uuid(), name: z.string() })),
});
export type LiveReport = z.infer<typeof LiveReportSchema>;

/** Le direct vu par sa boutique (le panneau, F2.14). */
export const LiveOwnSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  status: z.enum(LIVE_STATUSES),
  scheduledStartAt: instant,
  startedAt: instant.nullable(),
  endedAt: instant.nullable(),
  onscreenArticleId: z.uuid().nullable(),
  articles: z.array(LiveArticleSchema),
  /** Les réservations posées pendant ce direct, par état. */
  reservations: z.object({
    active: z.number().int().min(0),
    queued: z.number().int().min(0),
    consumed: z.number().int().min(0),
  }),
  /** La vidéo : le prestataire et ce qu'il a rendu. Factice : `null` partout. */
  video: z.object({
    provider: z.string(),
    ingestUrl: z.string().nullable(),
    playbackUrl: z.string().nullable(),
  }),
  report: LiveReportSchema.nullable(),
});
export type LiveOwn = z.infer<typeof LiveOwnSchema>;

/** Une ligne de « Mes directs ». */
export const LiveSummarySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  status: z.enum(LIVE_STATUSES),
  scheduledStartAt: instant,
  articleCount: z.number().int().min(0),
});
export type LiveSummary = z.infer<typeof LiveSummarySchema>;
export const LiveSummaryPageSchema = pageSchema(LiveSummarySchema);
export type LiveSummaryPage = z.infer<typeof LiveSummaryPageSchema>;

/** L'article à l'écran, vu par l'acheteuse : de quoi « Je prends » tout de suite. */
export const LiveOnscreenArticleSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  priceAriary: z.number().int(),
  promo: PromoSchema.nullable(),
  photo: z.object({ thumb: z.string(), list: z.string() }).nullable(),
  variants: z.array(PublicVariantSchema),
  soldOut: z.boolean(),
});
export type LiveOnscreenArticle = z.infer<typeof LiveOnscreenArticleSchema>;

/** `GET /directs/:id` — public ; relu toutes les trois secondes. */
export const LivePublicSchema = z.object({
  id: z.uuid(),
  boutique: ShopSummarySchema,
  title: z.string(),
  status: z.enum(LIVE_STATUSES),
  scheduledStartAt: instant,
  startedAt: instant.nullable(),
  playbackUrl: z.string().nullable(),
  onscreen: LiveOnscreenArticleSchema.nullable(),
  /** Les autres articles de la soirée, pour les repérer. */
  articles: z.array(
    LiveArticleSchema.pick({
      id: true,
      name: true,
      priceAriary: true,
      promo: true,
      thumb: true,
      soldOut: true,
    }),
  ),
});
export type LivePublic = z.infer<typeof LivePublicSchema>;

/** Un message du chat. Masqué : seule la boutique le voit encore (`hidden`). */
export const LiveMessageSchema = z.object({
  id: z.uuid(),
  /** Le prénom, ou `null` (l'écran écrit « Une cliente »). */
  author: z.string().nullable(),
  fromShop: z.boolean(),
  text: z.string(),
  at: instant,
  hidden: z.boolean(),
});
export type LiveMessage = z.infer<typeof LiveMessageSchema>;

/** `GET /directs/:id/messages?apres=<id>` — les suivants, du plus ancien au plus récent. */
export const LiveMessagesSchema = z.object({ elements: z.array(LiveMessageSchema) });
export type LiveMessages = z.infer<typeof LiveMessagesSchema>;

/** `GET /directs` — les directs en cours, pour l'accueil. */
export const LiveNowSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  boutique: ShopSummarySchema,
  startedAt: instant.nullable(),
});
export const LiveNowListSchema = z.object({ elements: z.array(LiveNowSchema) });
export type LiveNowList = z.infer<typeof LiveNowListSchema>;

const id = (x: string, motif: string) => (x === motif ? x : encodeURIComponent(x));

export const PATHS = {
  directs: '/boutique/directs',
  direct: (x: string = ':id') => `/boutique/directs/${id(x, ':id')}`,
  demarrer: (x: string = ':id') => `/boutique/directs/${id(x, ':id')}/demarrer`,
  pause: (x: string = ':id') => `/boutique/directs/${id(x, ':id')}/pause`,
  arreter: (x: string = ':id') => `/boutique/directs/${id(x, ':id')}/arreter`,
  articles: (x: string = ':id') => `/boutique/directs/${id(x, ':id')}/articles`,
  aLecran: (x: string = ':id') => `/boutique/directs/${id(x, ':id')}/a-lecran`,
  moderer: (x: string = ':id', m: string = ':messageId') =>
    `/boutique/directs/${id(x, ':id')}/messages/${id(m, ':messageId')}`,
  enCours: '/directs',
  public: (x: string = ':id') => `/directs/${id(x, ':id')}`,
  messages: (x: string = ':id') => `/directs/${id(x, ':id')}/messages`,
} as const;
