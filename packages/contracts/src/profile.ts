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
