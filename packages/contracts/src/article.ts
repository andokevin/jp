/**
 * Contrat — la boutique et ses articles (F1.1)
 *
 * Spec : `docs/specs/F1.1-article.md`. Ce que le serveur valide et ce que
 * l'écran infère : les **règles partagées** y vivent aussi, une seule fois —
 * le lien d'une boutique (`slugDe`, D1) et ce qui manque pour publier
 * (`missingToPublish`, RA-2). Un écran qui recalculerait l'une ou l'autre à sa
 * façon promettrait à la boutique ce que le serveur refuserait.
 *
 * Clés JSON en anglais, comme le reste du contrat ; les noms de règles et les
 * commentaires en français, comme la spec.
 */
import { z } from 'zod';
import { pageSchema } from './common.js';
import { UNIVERSES, type UniverseKey } from './universes.js';

// ── Bornes (RA-3, RA-6) ─────────────────────────────────────────────────────

/** RA-3 — au-delà, c'est une faute de frappe (un zéro de trop), pas un prix. */
export const PRICE_MAX_ARIARY = 50_000_000;
/** RA-3 — en dessous, aucun article réel ne se vend : c'est un zéro oublié. */
export const PRICE_MIN_ARIARY = 100;
export const NAME_MAX = 120;
export const DESCRIPTION_MAX = 4000;
export const SHORT_TEXT_MAX = 80;
export const QUANTITY_MAX = 9999;
/** RA-5 — de une à huit photos. */
export const PHOTOS_MAX = 8;
/** RA-5 — le corps d'une photo envoyée, après la compression du téléphone. */
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type PhotoType = (typeof PHOTO_TYPES)[number];

/** Les clés des univers, en tuple pour `z.enum`. */
const UNIVERSE_KEYS = UNIVERSES.map((u) => u.key) as unknown as readonly [
  UniverseKey,
  ...UniverseKey[],
];

const texte = (max: number) => z.string().trim().min(1).max(max);
/** Marque, matière : facultatifs, courts. */
export const texteCourt = texte(SHORT_TEXT_MAX);
export const priceSchema = z.number().int().min(PRICE_MIN_ARIARY).max(PRICE_MAX_ARIARY);
export const quantitySchema = z.number().int().min(0).max(QUANTITY_MAX);

// ── La boutique (RA-1, D1) ──────────────────────────────────────────────────

export const SHOP_NAME_MAX = 60;

/**
 * D1 — le lien lisible d'une boutique : minuscules, sans accent, des tirets.
 * « Chez Hanta — Wax & Co » → `chez-hanta-wax-co`. Rend `''` pour un nom sans
 * lettre ni chiffre : l'appelant choisit alors un repli.
 */
export function slugDe(nom: string): string {
  return nom
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
}

export const ShopOpenSchema = z.object({ name: texte(SHOP_NAME_MAX) }).strict();
export type ShopOpen = z.infer<typeof ShopOpenSchema>;

export const ShopOwnSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  slug: z.string().min(1),
});
export type ShopOwn = z.infer<typeof ShopOwnSchema>;

// ── Les photos (RA-5, D2) ───────────────────────────────────────────────────

/** Les trois tailles servies — jamais l'original (C1, C2). */
export const PHOTO_SIZES = { thumb: 160, list: 480, detail: 1080 } as const;
export type PhotoSize = keyof typeof PHOTO_SIZES;

export const PhotoUrlsSchema = z.object({
  thumb: z.string().min(1),
  list: z.string().min(1),
  detail: z.string().min(1),
});
export type PhotoUrls = z.infer<typeof PhotoUrlsSchema>;

/** `POST /boutique/photos` → 201. */
export const PhotoUploadedSchema = z.object({ id: z.uuid(), urls: PhotoUrlsSchema });
export type PhotoUploaded = z.infer<typeof PhotoUploadedSchema>;

const photoIds = z
  .array(z.uuid())
  .min(1)
  .max(PHOTOS_MAX)
  .refine((ids) => new Set(ids).size === ids.length, { message: 'doublon' });

// ── L'article ───────────────────────────────────────────────────────────────

export const ARTICLE_STATUSES = ['draft', 'online', 'hidden', 'sold_out'] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

/** `POST /boutique/articles` — RA-2 : un brouillon, complet ou non. */
export const ArticleCreateSchema = z
  .object({
    universeKey: z.enum(UNIVERSE_KEYS),
    name: texte(NAME_MAX),
    priceAriary: priceSchema,
    photoIds,
    /** RA-7 — la quantité de l'unique variante `taille_unique`. */
    quantity: quantitySchema,
    description: texte(DESCRIPTION_MAX).optional(),
    categoryId: z.uuid().optional(),
    brand: texteCourt.optional(),
    material: texteCourt.optional(),
  })
  .strict();
export type ArticleCreate = z.infer<typeof ArticleCreateSchema>;

/** `POST /boutique/articles/express` — RA-4 : trois champs, le reste après le direct. */
export const ArticleExpressSchema = z
  .object({
    universeKey: z.enum(UNIVERSE_KEYS),
    photoId: z.uuid(),
    priceAriary: priceSchema,
    quantity: quantitySchema,
  })
  .strict();
export type ArticleExpress = z.infer<typeof ArticleExpressSchema>;

/** `PATCH /boutique/articles/:id` — au moins un champ ; `null` efface un facultatif. */
export const ArticlePatchSchema = z
  .object({
    name: texte(NAME_MAX),
    priceAriary: priceSchema,
    photoIds,
    description: texte(DESCRIPTION_MAX).nullable(),
    categoryId: z.uuid().nullable(),
    brand: texteCourt.nullable(),
    material: texteCourt.nullable(),
  })
  .partial()
  .strict()
  .refine((p) => Object.keys(p).length > 0, { message: 'vide' });
export type ArticlePatch = z.infer<typeof ArticlePatchSchema>;

/** RA-2 — ce qui manque pour publier (R-A1), dans l'ordre de la fiche. */
export const MISSING_FIELDS = ['photo', 'name', 'price', 'category'] as const;
export type MissingField = (typeof MISSING_FIELDS)[number];

/**
 * RA-2 — la règle de publication, appelée par le serveur ET par l'écran. Un
 * nom provisoire d'article express (RA-4) compte comme un nom : il est vrai,
 * seulement peu parlant, et la boutique le change quand elle veut.
 */
export function missingToPublish(fiche: {
  readonly photoCount: number;
  readonly name: string | null | undefined;
  readonly priceAriary: number | null | undefined;
  readonly categoryId: string | null | undefined;
}): MissingField[] {
  const manque: MissingField[] = [];
  if (fiche.photoCount < 1) manque.push('photo');
  if (!fiche.name || fiche.name.trim().length === 0) manque.push('name');
  if (!fiche.priceAriary || fiche.priceAriary < PRICE_MIN_ARIARY) manque.push('price');
  if (!fiche.categoryId) manque.push('category');
  return manque;
}

export const ArticlePhotoSchema = z.object({ id: z.uuid(), urls: PhotoUrlsSchema });
export type ArticlePhoto = z.infer<typeof ArticlePhotoSchema>;

/** Une variante vue par sa boutique. `size` vaut `taille_unique` sans taille. */
export const VariantOwnSchema = z.object({
  id: z.uuid(),
  size: z.string(),
  color: z.string(),
  stock: z.number().int(),
  reserved: z.number().int(),
});
export type VariantOwn = z.infer<typeof VariantOwnSchema>;

/** La fiche vue par sa boutique. */
export const ArticleOwnSchema = z.object({
  id: z.uuid(),
  universeKey: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  priceAriary: z.number().int(),
  status: z.enum(ARTICLE_STATUSES),
  categoryId: z.string().nullable(),
  brand: z.string().nullable(),
  material: z.string().nullable(),
  photos: z.array(ArticlePhotoSchema),
  variants: z.array(VariantOwnSchema),
  /** R-A3 — toutes les variantes à zéro disponible. */
  soldOut: z.boolean(),
  missingToPublish: z.array(z.enum(MISSING_FIELDS)),
  createdAt: z.iso.datetime({ offset: true }),
});
export type ArticleOwn = z.infer<typeof ArticleOwnSchema>;

/** Une ligne de « Mes articles » : la vignette « liste », jamais le détail (C1). */
export const ArticleListItemSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  priceAriary: z.number().int(),
  status: z.enum(ARTICLE_STATUSES),
  photo: z.string().nullable(),
  stock: z.number().int(),
  soldOut: z.boolean(),
  missingToPublish: z.array(z.enum(MISSING_FIELDS)),
});
export type ArticleListItem = z.infer<typeof ArticleListItemSchema>;

export const ArticleListSchema = pageSchema(ArticleListItemSchema);
export type ArticleList = z.infer<typeof ArticleListSchema>;

export const PATHS = {
  boutique: '/moi/boutique',
  photos: '/boutique/photos',
  articles: '/boutique/articles',
  express: '/boutique/articles/express',
  article: '/boutique/articles/:id',
} as const;

/** L'adresse d'UN article de sa boutique. */
export function articlePath(id: string): string {
  return `${PATHS.articles}/${encodeURIComponent(id)}`;
}
