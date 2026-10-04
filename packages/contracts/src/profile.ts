/**
 * Contrat — le profil acheteur, F0.5
 *
 * Spécification : `docs/specs/F0.5-profil-acheteur.md`.
 *
 * **Chaque liste de ce fichier existe en deux copies** : ici, et dans un
 * `CHECK` de `buyer_profile`. Une valeur que la base accepte mais qu'aucun écran
 * ne sait afficher est une valeur morte ; une valeur que l'écran propose mais
 * que la base refuse est un enregistrement qui échoue. Le test
 * `profil-schema.test.ts` lit `pg_constraint` et refuse que les deux copies
 * divergent.
 *
 * ⚠ Identifiants de schéma en anglais, **clés JSON en français** — la
 * convention du dépôt.
 */
import { z } from 'zod';
import { clothingPreferences } from './auth.js';

/**
 * L'échelle de comparaison des tailles : des bandes lettres *(spec §2)*.
 *
 * Le profil stocke la bande, jamais la saisie : « 38 », « T38 » et « M » sont
 * la même acheteuse, et une seule écriture de la correspondance évite que deux
 * écrans la refassent différemment.
 */
export const SIZE_BANDS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL'] as const;
export type SizeBand = (typeof SIZE_BANDS)[number];

/** Pointures EU entières : une demi-pointure n'existe pas sur le marché visé. */
export const SHOE_SIZE_MIN = 34;
export const SHOE_SIZE_MAX = 48;

/**
 * Cinq silhouettes, pas quatre *(spec §3)* : sans la ronde, une part réelle
 * des acheteuses choisirait une valeur fausse — et un avis filtré sur une
 * morphologie fausse égare plus qu'il n'aide.
 *
 * Valeurs en anglais : c'est l'énuméré `morphology` de la base, et toute la
 * base est en anglais depuis le chantier Prisma. Les libellés vivent côté
 * écran.
 */
export const MORPHOLOGIES = [
  'hourglass',
  'pear',
  'inverted_triangle',
  'rectangle',
  'round',
] as const;
export type Morphology = (typeof MORPHOLOGIES)[number];

/** `traditionnel` (lamba, akanjo) : une catégorie de vente réelle, distincte du wax. */
export const STYLES = ['classique', 'moderne', 'wax', 'sport', 'soiree', 'traditionnel'] as const;
export type Style = (typeof STYLES)[number];
export const STYLES_MAX = 6;

/**
 * Douze couleurs nommées que tout le monde distingue *(spec §3.1)*.
 * « Multicolore » et « imprimé » sont des motifs, pas des couleurs.
 */
export const COLORS = [
  'noir',
  'blanc',
  'gris',
  'beige',
  'marron',
  'rouge',
  'rose',
  'orange',
  'jaune',
  'vert',
  'bleu',
  'violet',
] as const;
export type Color = (typeof COLORS)[number];
export const COLORS_MAX = 5;

/** Budget en Ariary entiers : `0 ≤ min ≤ max ≤ BUDGET_MAX`. */
export const BUDGET_MAX = 10_000_000;

/** Tour de poitrine, de taille, de hanches : centimètres entiers. */
export const MEASURE_MIN_CM = 40;
export const MEASURE_MAX_CM = 200;

// ═══════════════════════════════════════════════════════════════════════════
// L'échelle — une seule écriture de la correspondance
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Tailles FR/EU femme → bande *(spec §2)*. Une bande lettre recouvre parfois
 * deux tailles numériques (XS = 32–34) sans mentir. Les tailles impaires
 * n'existent pas dans cette échelle : elles ne se rangent nulle part.
 */
const NUMERIQUES: Readonly<Record<number, SizeBand>> = {
  32: 'XS',
  34: 'XS',
  36: 'S',
  38: 'M',
  40: 'L',
  42: 'XL',
  44: 'XXL',
  46: '3XL',
  48: '4XL',
  50: '4XL',
};

/** Les écritures courantes des grandes tailles, ramenées à la bande du contrat. */
const ALIAS: Readonly<Record<string, SizeBand>> = {
  '2XL': 'XXL',
  XXXL: '3XL',
  XXXXL: '4XL',
};

/**
 * Ramène à une bande tout ce qui circule : `38`, `T38`, `EU 38`, ` m `, `2XL`.
 *
 * **Rend `null` pour une valeur inconnue — jamais une bande devinée.** Une
 * taille mal rangée présélectionnerait la mauvaise case dans « Je prends »
 * *(R-J1)* : ne rien présélectionner est le moindre mal.
 *
 * Seul l'univers mode s'y lit : les tailles homme et enfant n'ont pas cette
 * correspondance *(spec §2, contrepartie assumée)*.
 */
export function sizeBand(saisie: string): SizeBand | null {
  const s = saisie
    .trim()
    .toUpperCase()
    .replace(/^(TAILLE|EU|FR|T)\s*/u, '')
    .replace(/\s+/gu, '');
  if ((SIZE_BANDS as readonly string[]).includes(s)) return s as SizeBand;
  if (s in ALIAS) return ALIAS[s]!;
  if (/^\d{2}$/u.test(s)) return NUMERIQUES[Number(s)] ?? null;
  return null;
}

/**
 * La taille de l'article qui tombe dans la bande de la personne, **écrite comme
 * l'article l'écrit** (« 38 », pas « M ») — c'est elle que la feuille « Je
 * prends » présélectionne *(R-J1)*. `null` si aucune, ou si la bande est vide.
 */
export function pickPreferredSize(
  bande: SizeBand | null,
  taillesArticle: readonly string[],
): string | null {
  if (bande === null) return null;
  return taillesArticle.find((t) => sizeBand(t) === bande) ?? null;
}

// ═══════════════════════════════════════════════════════════════════════════
// Le contrat de `GET` / `PUT /moi/profil`
// ═══════════════════════════════════════════════════════════════════════════

export const PATHS = {
  profil: '/moi/profil',
} as const;

const sansDoublon = <T>(valeurs: readonly T[]) => new Set(valeurs).size === valeurs.length;

const mesure = z.number().int().min(MEASURE_MIN_CM).max(MEASURE_MAX_CM).nullable();

/**
 * Le formulaire entier *(spec §5)*. `PUT` **remplace** : un champ vidé vaut
 * `null` (ou `[]` pour une liste) ; il n'y a pas de champ « absent ».
 *
 * `.strict()` partout : une clé inconnue est une faute de l'appelant, pas une
 * donnée à ignorer en silence.
 */
export const BuyerProfileSchema = z
  .object({
    tailleHaut: z.enum(SIZE_BANDS).nullable(),
    tailleBas: z.enum(SIZE_BANDS).nullable(),
    pointure: z.number().int().min(SHOE_SIZE_MIN).max(SHOE_SIZE_MAX).nullable(),
    morphologie: z.enum(MORPHOLOGIES).nullable(),
    /** Une fourchette en Ariary entiers, ou rien : jamais une borne seule. */
    budget: z
      .object({
        min: z.number().int().min(0).max(BUDGET_MAX),
        max: z.number().int().min(0).max(BUDGET_MAX),
      })
      .strict()
      .refine((b) => b.min <= b.max, { message: 'Le minimum dépasse le maximum.', path: ['min'] })
      .nullable(),
    styles: z
      .array(z.enum(STYLES))
      .max(STYLES_MAX)
      .refine(sansDoublon, { message: 'Un style est en double.' }),
    couleurs: z
      .array(z.enum(COLORS))
      .max(COLORS_MAX)
      .refine(sansDoublon, { message: 'Une couleur est en double.' }),
    mesures: z.object({ poitrine: mesure, taille: mesure, hanches: mesure }).strict(),
    /** Les types de vêtements de l'inscription *(F0.1)*, repris tels quels. */
    categories: clothingPreferences,
  })
  .strict();
export type BuyerProfile = z.infer<typeof BuyerProfileSchema>;

/** Le profil d'une personne qui n'a encore rien dit — valide tel quel. */
export const EMPTY_PROFILE: BuyerProfile = {
  tailleHaut: null,
  tailleBas: null,
  pointure: null,
  morphologie: null,
  budget: null,
  styles: [],
  couleurs: [],
  mesures: { poitrine: null, taille: null, hanches: null },
  categories: [],
};

/**
 * La réponse : le profil, et le prénom et la photo **en lecture seule** — ils
 * appartiennent au compte (`PATCH /identite/profil`, F0.1). Deux routes pour
 * le même prénom finiraient par diverger *(spec §1)*.
 */
export const BuyerProfileResponseSchema = z
  .object({
    prenom: z.string().nullable(),
    photoUrl: z.string().nullable(),
    profil: BuyerProfileSchema,
  })
  .strict();
export type BuyerProfileResponse = z.infer<typeof BuyerProfileResponseSchema>;
