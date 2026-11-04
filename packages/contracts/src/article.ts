/**
 * Contrat — la boutique, ses articles et leurs variantes (F1.1, F1.2)
 *
 * Specs : `docs/specs/F1.1-article.md`, `docs/specs/F1.2-variantes.md`. Ce que le serveur valide et ce que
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
import { MeasurementsSchema } from './measure.js';
import { UNIVERSES, type UniverseKey } from './universes.js';

// ── F1.18 — état et avertissements (RF-1, RF-4) ────────────────────────────

/** RF-1 — quatre valeurs, pas douze (`clothing_condition` en base). */
export const CLOTHING_CONDITIONS = ['new_with_tags', 'excellent', 'good', 'fair'] as const;
export type ClothingCondition = (typeof CLOTHING_CONDITIONS)[number];

/** RF-4 — sous ce nombre de photos, un avertissement (jamais un refus). */
export const PHOTOS_RECOMMANDEES = 3;
export const PUBLISH_WARNINGS = ['few_photos'] as const;
export type PublishWarning = (typeof PUBLISH_WARNINGS)[number];

/** RF-4 — ce que la publication signale sans l'empêcher. */
export function avertissementsPublication(fiche: {
  readonly photoCount: number;
}): readonly PublishWarning[] {
  return fiche.photoCount < PHOTOS_RECOMMANDEES ? ['few_photos'] : [];
}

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

/** La clé d'un univers, pour les schémas qui la portent (F1.11 : la fiche publique). */
export const universeKey = z.enum(UNIVERSE_KEYS);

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
  /** F1.11 (D3) — « À propos ». Défaut `null` : un serveur plus ancien ne l'envoie pas. */
  description: z.string().nullable().default(null),
  /** F5.9 (RD-2) — le délai que la boutique annonce elle-même (jours). */
  declaredShippingDays: z.number().int().min(1).nullable().default(null),
  /** F5.9 (RD-1) — son délai mesuré, s'il l'est (3 expéditions au moins). */
  measuredShippingDays: z.number().int().min(1).nullable().default(null),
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

// ── Les variantes (F1.2, RV-1 à RV-8) ──────────────────────────────────────

/**
 * La taille d'un article sans taille. **Une valeur et non `NULL`** : la taille
 * fait partie de l'unicité `(article_id, taille, couleur)`, et `NULL` n'est
 * jamais égal à `NULL` en SQL.
 */
export const SIZE_ONE = 'taille_unique';
export const SIZE_MAX = 20;
export const COLOR_MAX = 30;
/** RV-1 — dix tailles × six couleurs : au-delà, ce n'est plus un article. */
export const GRID_MAX = 60;

/** Les tailles en lettres (`S`, `xl`, `3XL`), qu'on écrit en majuscules. */
const TAILLE_LETTRES = /^(\d*)(X*)([SML])$/;

/**
 * RV-1 — `m` et ` M ` donnent `M`, `xxl` donne `XXL` ; « 38 » et « 4 ans »
 * restent tels quels, espaces réduits. Une taille vide vaut `taille_unique`.
 */
export function normaliserTaille(brut: string): string {
  const t = brut.trim().replace(/\s+/g, ' ');
  if (t.length === 0 || t.toLowerCase() === SIZE_ONE) return SIZE_ONE;
  return TAILLE_LETTRES.test(t.toUpperCase()) ? t.toUpperCase() : t;
}

/** RV-1 — `bleu  CIEL` donne `Bleu ciel`. Une couleur vide reste vide (« sans couleur »). */
export function normaliserCouleur(brut: string): string {
  const c = brut.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
  const premiere = [...c][0];
  return premiere ? premiere.toLocaleUpperCase('fr') + c.slice(premiere.length) : '';
}

/** L'identité d'une variante dans une grille : sa taille et sa couleur, normalisées. */
export function cleVariante(taille: string, couleur: string): string {
  return JSON.stringify([normaliserTaille(taille), normaliserCouleur(couleur)]);
}

/** Le rang d'une taille en lettres : XS −2, S −1, M 0, L 1, XL 2, 3XL 4. `null` sinon. */
function rangLettres(t: string): number | null {
  const m = TAILLE_LETTRES.exec(t);
  if (!m) return null;
  const [, chiffre = '', x = '', base] = m;
  // « 3XL » s'écrit avec un seul X ; « 3XXL » ne veut rien dire.
  if (chiffre && x.length !== 1) return null;
  const nbX = chiffre ? Number(chiffre) : x.length;
  if (base === 'M') return nbX === 0 ? 0 : null;
  return base === 'S' ? -1 - nbX : 1 + nbX;
}

/** Le nombre en tête d'une taille chiffrée (« 38 », « 4 ans », « 36,5 »), ou `null`. */
function nombreEnTete(t: string): number | null {
  const m = /^(\d+(?:[.,]\d+)?)/.exec(t);
  return m?.[1] ? Number(m[1].replace(',', '.')) : null;
}

/**
 * RV-8 — l'ordre du vêtement : `taille_unique`, puis XXS … XXL, 3XL…, puis les
 * tailles chiffrées croissantes, puis le reste par ordre alphabétique. Pour
 * `Array.prototype.sort`, sur des tailles normalisées.
 */
export function comparerTailles(a: string, b: string): number {
  const groupe = (t: string): readonly [number, number] => {
    if (t === SIZE_ONE) return [0, 0];
    const lettres = rangLettres(t);
    if (lettres !== null) return [1, lettres];
    const n = nombreEnTete(t);
    return n !== null ? [2, n] : [3, 0];
  };
  const [ga, ra] = groupe(a);
  const [gb, rb] = groupe(b);
  if (ga !== gb) return ga - gb;
  if (ra !== rb) return ra - rb;
  return a.localeCompare(b, 'fr', { numeric: true });
}

/** « M · Bleu », « M », « Bleu » ; `—` pour la variante d'un article sans taille ni couleur. */
export function libelleVariante(taille: string, couleur: string): string {
  return (
    [taille === SIZE_ONE ? '' : taille, couleur].filter((x) => x.length > 0).join(' · ') || '—'
  );
}

export const GRID_PROBLEMS = [
  'vide',
  'trop',
  'doublon',
  'taille_partielle',
  'couleur_partielle',
] as const;
export type GridProblem = (typeof GRID_PROBLEMS)[number];

/**
 * RV-1, RV-2 — ce qui rend une grille inacceptable, ou `null`. Sur des cases
 * normalisées ; appelée par le schéma (donc le serveur) et par l'écran.
 */
export function problemeGrille(
  cases: readonly { readonly size: string; readonly color: string }[],
): GridProblem | null {
  if (cases.length === 0) return 'vide';
  if (cases.length > GRID_MAX) return 'trop';
  const cles = new Set(cases.map((c) => cleVariante(c.size, c.color)));
  if (cles.size !== cases.length) return 'doublon';
  const avecTaille = cases.filter((c) => c.size !== SIZE_ONE).length;
  if (avecTaille > 0 && avecTaille < cases.length) return 'taille_partielle';
  const avecCouleur = cases.filter((c) => c.color.length > 0).length;
  if (avecCouleur > 0 && avecCouleur < cases.length) return 'couleur_partielle';
  return null;
}

/** Une case de la grille : taille et couleur facultatives, normalisées à la lecture (D2). */
export const VariantCellSchema = z
  .object({
    size: z
      .string()
      .max(SIZE_MAX * 2)
      .default('')
      .transform(normaliserTaille)
      .pipe(z.string().min(1).max(SIZE_MAX)),
    color: z
      .string()
      .max(COLOR_MAX * 2)
      .default('')
      .transform(normaliserCouleur)
      .pipe(z.string().max(COLOR_MAX)),
    quantity: quantitySchema,
  })
  .strict();
export type VariantCell = z.infer<typeof VariantCellSchema>;

const grilleSchema = z
  .array(VariantCellSchema)
  .min(1)
  .max(GRID_MAX)
  .superRefine((cases, ctx) => {
    const probleme = problemeGrille(cases);
    if (probleme) ctx.addIssue({ code: 'custom', message: probleme });
  });

/** `PUT /boutique/articles/:id/variantes` — la grille entière (D1). */
export const VariantGridSchema = z.object({ variants: grilleSchema }).strict();
export type VariantGrid = z.infer<typeof VariantGridSchema>;

// ── V2-2 — la promotion d'un article (F1.9, R-U2, R-U9, R-U11) ────────────

/**
 * R-U11 — une promotion a TOUJOURS une fin : un prix barré qui reste barré
 * est un mensonge commercial. Une heure au moins, trente jours au plus.
 */
export const PROMO_DUREE_MIN_MS = 60 * 60 * 1000;
export const PROMO_DUREE_MAX_JOURS = 30;
/** Les durées proposées à l'écran, en jours. */
export const PROMO_DUREES_JOURS = [1, 3, 7, 14, 30] as const;
/** Sous 5 %, la remise est du bruit ; au-delà de 90 %, une faute de frappe. */
export const REMISE_MIN_POURCENT = 5;
export const REMISE_MAX_POURCENT = 90;

/** La remise affichée, en pour cent entier (« -23 % »). `0` si le prix n'est pas plus bas. */
export function remisePourcent(origine: number, prix: number): number {
  if (origine <= 0 || prix >= origine) return 0;
  return Math.round(((origine - prix) * 100) / origine);
}

export const PROMO_PROBLEMS = ['pas_moins_cher', 'remise_faible', 'remise_forte'] as const;
export type PromoProblem = (typeof PROMO_PROBLEMS)[number];

/**
 * Le prix promotionnel convient-il au prix d'origine ? Appelée par le
 * serveur ET par la feuille « Promotion » : le bouton s'éteint dès la frappe.
 */
export function problemePromo(origine: number, prix: number): PromoProblem | null {
  if (prix >= origine) return 'pas_moins_cher';
  const remise = ((origine - prix) * 100) / origine;
  if (remise < REMISE_MIN_POURCENT) return 'remise_faible';
  if (remise > REMISE_MAX_POURCENT) return 'remise_forte';
  return null;
}

export const PROMO_END_PROBLEMS = ['trop_tot', 'trop_tard'] as const;
export type PromoEndProblem = (typeof PROMO_END_PROBLEMS)[number];

/** La fin choisie est-elle dans la fenêtre permise, vue de `maintenant` ? */
export function problemeFinPromo(fin: Date, maintenant: Date): PromoEndProblem | null {
  const ecart = fin.getTime() - maintenant.getTime();
  // Cinq minutes de grâce de chaque côté : l'horloge du téléphone dérive.
  const grace = 5 * 60 * 1000;
  if (ecart < PROMO_DUREE_MIN_MS - grace) return 'trop_tot';
  if (ecart > PROMO_DUREE_MAX_JOURS * 24 * 3_600_000 + grace) return 'trop_tard';
  return null;
}

/** La promotion en cours d'un article : le prix barré, la fin, la remise. */
export const PromoSchema = z.object({
  originalPriceAriary: z.number().int(),
  endsAt: z.iso.datetime({ offset: true }),
  percent: z.number().int().min(1).max(99),
});
export type Promo = z.infer<typeof PromoSchema>;

/**
 * `PUT /boutique/articles/:id/promotion` — le prix payé pendant la promotion
 * et sa fin. Le prix barré n'est PAS saisi : c'est le prix d'avant (RB7).
 */
export const ArticlePromoSetSchema = z
  .object({ priceAriary: priceSchema, endsAt: z.iso.datetime({ offset: true }) })
  .strict();
export type ArticlePromoSet = z.infer<typeof ArticlePromoSetSchema>;

// ── V2-2 — la création en lot (F1.3) ───────────────────────────────────────

/** Un arrivage photographié d'un coup : trente pièces au plus par envoi. */
export const BATCH_MAX = 30;

/**
 * `POST /boutique/articles/lot` — une photo par article, un prix de départ
 * commun ; chaque fiche se complète ensuite (`PATCH`). Des brouillons.
 */
export const ArticleBatchSchema = z
  .object({
    universeKey: z.enum(UNIVERSE_KEYS),
    priceAriary: priceSchema,
    quantity: quantitySchema.default(1),
    photoIds: z
      .array(z.uuid())
      .min(1)
      .max(BATCH_MAX)
      .refine((ids) => new Set(ids).size === ids.length, { message: 'doublon' }),
  })
  .strict();
export type ArticleBatch = z.infer<typeof ArticleBatchSchema>;

// ── L'article ───────────────────────────────────────────────────────────────

/** Les valeurs de la base. `sold_out` n'y est plus jamais écrit (F1.7, D2). */
export const ARTICLE_STATUSES = ['draft', 'online', 'hidden', 'sold_out'] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

// ── Les états (F1.7, RE-1, RE-2, D1) ────────────────────────────────────────

/** RE-1 — les trois états qui s'écrivent ; « épuisé » est calculé (`soldOut`). */
export const SETTABLE_STATUSES = ['draft', 'online', 'hidden'] as const;
export type SettableStatus = (typeof SETTABLE_STATUSES)[number];

/**
 * RE-2 — d'où vers où. On ne masque pas ce qui n'a jamais été montré :
 * brouillon → masqué n'existe pas.
 */
export const TRANSITIONS: Readonly<Record<SettableStatus, readonly SettableStatus[]>> = {
  draft: ['online'],
  online: ['hidden', 'draft'],
  hidden: ['online', 'draft'],
};

/** D1 — la transition est-elle permise ? Rester dans son état l'est toujours. */
export function peutPasser(de: ArticleStatus, vers: SettableStatus): boolean {
  if (de === vers) return true;
  return de !== 'sold_out' && TRANSITIONS[de].includes(vers);
}

/** `PATCH /boutique/articles/:id/statut` — l'état CIBLE (D5). */
export const ArticleStatusChangeSchema = z.object({ status: z.enum(SETTABLE_STATUSES) }).strict();
export type ArticleStatusChange = z.infer<typeof ArticleStatusChangeSchema>;

/** `POST /boutique/articles` — RA-2 : un brouillon, complet ou non. */
export const ArticleCreateSchema = z
  .object({
    universeKey: z.enum(UNIVERSE_KEYS),
    name: texte(NAME_MAX),
    priceAriary: priceSchema,
    photoIds,
    /** RA-7 — la quantité de l'unique variante `taille_unique`… */
    quantity: quantitySchema.optional(),
    /** …ou la grille (F1.2, RV-7). L'une ou l'autre, jamais les deux. */
    variants: grilleSchema.optional(),
    description: texte(DESCRIPTION_MAX).optional(),
    categoryId: z.uuid().optional(),
    brand: texteCourt.optional(),
    material: texteCourt.optional(),
    /** F1.18 (RF-1) — facultatif. */
    condition: z.enum(CLOTHING_CONDITIONS).optional(),
    /** F1.18 (RF-2) — la forme ici ; les bornes du gabarit : `measure.validerMesures`. */
    measurements: MeasurementsSchema.optional(),
  })
  .strict()
  .refine((a) => (a.quantity === undefined) !== (a.variants === undefined), {
    path: ['variants'],
    message: 'quantite_ou_grille',
  });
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
    /** F1.15 (RA-2, D6) — l'achat depuis la fiche, hors direct. */
    directPurchase: z.boolean(),
    /** F1.18 — `null` efface. */
    condition: z.enum(CLOTHING_CONDITIONS).nullable(),
    measurements: MeasurementsSchema.nullable(),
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

/** Une variante ACTIVE vue par sa boutique, dans l'ordre de la grille (RV-8). `size` vaut `taille_unique` sans taille. */
export const VariantOwnSchema = z.object({
  id: z.uuid(),
  size: z.string(),
  color: z.string(),
  stock: z.number().int(),
  reserved: z.number().int(),
  /** RV-5 — rien de disponible (stock moins réservé) : barrée, pas cachée. */
  soldOut: z.boolean(),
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
  /** F1.7 (D3) — la première mise en ligne ; `null` tant que brouillon. */
  publishedAt: z.iso.datetime({ offset: true }).nullable(),
  /** F1.15 (RA-2) — l'achat depuis la fiche. Défaut `true` : un serveur plus ancien ne l'envoie pas. */
  directPurchase: z.boolean().default(true),
  /** F1.18 — défauts : un serveur plus ancien ne les envoie pas. */
  condition: z.enum(CLOTHING_CONDITIONS).nullable().default(null),
  measurements: MeasurementsSchema.nullable().default(null),
  measured: z.boolean().default(false),
  /** RF-4 — ce que la publication signale sans l'empêcher (moins de 3 photos). */
  publishWarnings: z.array(z.enum(PUBLISH_WARNINGS)).default([]),
  missingToPublish: z.array(z.enum(MISSING_FIELDS)),
  /** V2-2 (F1.9) — la promotion en cours. Défaut `null` : un serveur plus ancien ne l'envoie pas. */
  promo: PromoSchema.nullable().default(null),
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
  /** V2-2 (F1.9) — la promotion en cours. */
  promo: PromoSchema.nullable().default(null),
});
export type ArticleListItem = z.infer<typeof ArticleListItemSchema>;

export const ArticleListSchema = pageSchema(ArticleListItemSchema);
export type ArticleList = z.infer<typeof ArticleListSchema>;

/** `POST /boutique/articles/lot` → 201 : les fiches créées, dans l'ordre des photos. */
export const ArticleBatchResultSchema = z.object({ articles: z.array(ArticleOwnSchema) });
export type ArticleBatchResult = z.infer<typeof ArticleBatchResultSchema>;

export const PATHS = {
  boutique: '/moi/boutique',
  photos: '/boutique/photos',
  articles: '/boutique/articles',
  express: '/boutique/articles/express',
  article: '/boutique/articles/:id',
  /** F1.2 (D1) — la grille entière. */
  grille: '/boutique/articles/:id/variantes',
  /**
   * F1.7 (D5) — l'état d'UN article. Sans argument : le motif de la route
   * (`:id`), pour l'enregistrer côté serveur.
   */
  statut: (id: string = ':id') =>
    `/boutique/articles/${id === ':id' ? id : encodeURIComponent(id)}/statut`,
  /** V2-2 (F1.3) — des brouillons, une photo chacun. */
  lot: '/boutique/articles/lot',
  /** V2-2 (F1.9) — `PUT` lance ou change, `DELETE` arrête. Sans argument : le motif. */
  promotion: (id: string = ':id') =>
    `/boutique/articles/${id === ':id' ? id : encodeURIComponent(id)}/promotion`,
  /** V2-2 (F1.8) — une copie en brouillon, quantités à zéro. */
  dupliquer: (id: string = ':id') =>
    `/boutique/articles/${id === ':id' ? id : encodeURIComponent(id)}/dupliquer`,
} as const;

/** L'adresse d'UN article de sa boutique. */
export function articlePath(id: string): string {
  return `${PATHS.articles}/${encodeURIComponent(id)}`;
}

/** F1.2 — l'adresse de la grille d'UN article. */
export function grillePath(id: string): string {
  return `${articlePath(id)}/variantes`;
}
