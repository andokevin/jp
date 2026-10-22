/**
 * Contrat — les catégories de référence (F1.7, D4)
 *
 * Spec : `docs/specs/F1.7-etats-article.md`. **La liste vit ici, pas en
 * base** : le seed l'écrit (insertion ou mise à jour), une correction arrive
 * donc en base au déploiement suivant. Les identifiants sont FIXES — un
 * article les référence, une fonctionnalité (F1.18 : les gabarits de mesure)
 * aussi.
 *
 * Deux niveaux : un groupe (« Vêtements ») et ses feuilles (« Robes »). Un
 * article ne se range que dans une FEUILLE de son univers (RE-6).
 *
 * ⚠ **Le malgache est proposé, non certifié** : il attend une relecture.
 */
import { z } from 'zod';
import type { UniverseKey } from './universes.js';

export const DOMAINE = 'category' as const;

export interface CategoryRef {
  readonly id: string;
  readonly parentId: string | null;
  readonly universeKey: UniverseKey;
  readonly fr: string;
  readonly mg: string;
  readonly en: string;
  /** L'ordre parmi ses sœurs. */
  readonly position: number;
}

/**
 * `01920000-0000-7000-8000-000000000NNN` : NNN = 1xx Mode, 2xx Beauté. En
 * Mode, chaque groupe a son dizaine (`x01`, `x11`…) et ses feuilles suivent :
 * F1.18 (gabarits de mesure) et les fonctionnalités suivantes les citent.
 */
const id = (n: number) => `01920000-0000-7000-8000-${String(n).padStart(12, '0')}`;

type Ligne = readonly [n: number, parent: number | null, fr: string, mg: string, en: string];

const MODE: readonly Ligne[] = [
  [101, null, 'Femme', 'Vehivavy', 'Women'],
  [102, 101, 'Robes', 'Rôba', 'Dresses'],
  [103, 101, 'Hauts', 'Akanjo ambony', 'Tops'],
  [104, 101, 'Pantalons et jupes', 'Pataloha sy zipo', 'Trousers and skirts'],
  [105, 101, 'Ensembles', 'Akanjo mitambatra', 'Sets'],
  [106, 101, 'Lingerie', 'Atin’akanjo', 'Lingerie'],
  [107, 101, 'Maillots de bain', 'Akanjo filomanosana', 'Swimwear'],
  [108, 101, 'Vestes et manteaux', 'Palitao', 'Jackets and coats'],
  [109, 101, 'Tenues traditionnelles', 'Akanjo nentim-paharazana', 'Traditional wear'],
  [111, null, 'Homme', 'Lehilahy', 'Men'],
  [112, 111, 'Chemises et t-shirts', 'Lobaka sy akanjo fohy', 'Shirts and T-shirts'],
  [113, 111, 'Pantalons', 'Pataloha', 'Trousers'],
  [114, 111, 'Ensembles', 'Akanjo mitambatra', 'Sets'],
  [115, 111, 'Vestes', 'Palitao', 'Jackets'],
  [116, 111, 'Tenues traditionnelles', 'Akanjo nentim-paharazana', 'Traditional wear'],
  [121, null, 'Enfant', 'Ankizy', 'Children'],
  [122, 121, 'Fille', 'Zazavavy', 'Girls'],
  [123, 121, 'Garçon', 'Zazalahy', 'Boys'],
  [124, 121, 'Bébé', 'Zazakely', 'Babies'],
  [131, null, 'Chaussures', 'Kiraro', 'Shoes'],
  [132, 131, 'Chaussures femme', 'Kiraro vehivavy', 'Women’s shoes'],
  [133, 131, 'Chaussures homme', 'Kiraro lehilahy', 'Men’s shoes'],
  [134, 131, 'Chaussures enfant', 'Kiraro ankizy', 'Children’s shoes'],
  [141, null, 'Accessoires', 'Kojakoja', 'Accessories'],
  [142, 141, 'Sacs', 'Kitapo', 'Bags'],
  [143, 141, 'Bijoux', 'Firavaka', 'Jewellery'],
  [144, 141, 'Ceintures', 'Fehikibo', 'Belts'],
  [145, 141, 'Foulards et chapeaux', 'Saroka sy satroka', 'Scarves and hats'],
  [146, 141, 'Lunettes', 'Solomaso', 'Eyewear'],
];

const BEAUTE: readonly Ligne[] = [
  [200, null, 'Visage', 'Tarehy', 'Face'],
  [201, 200, 'Soins du visage', 'Fikarakarana tarehy', 'Skincare'],
  [202, 200, 'Maquillage', 'Haingon-tarehy', 'Make-up'],
  [210, null, 'Corps', 'Vatana', 'Body'],
  [211, 210, 'Soins du corps', 'Fikarakarana vatana', 'Body care'],
  [212, 210, 'Parfums', 'Ranomanitra', 'Fragrances'],
  [220, null, 'Cheveux', 'Volo', 'Hair'],
  [221, 220, 'Soins des cheveux', 'Fikarakarana volo', 'Hair care'],
  [222, 220, 'Perruques et tissages', 'Volo fanampiny', 'Wigs and weaves'],
];

function versRefs(universeKey: UniverseKey, lignes: readonly Ligne[]): CategoryRef[] {
  const rang = new Map<number | null, number>();
  return lignes.map(([n, parent, fr, mg, en]) => {
    const position = rang.get(parent) ?? 0;
    rang.set(parent, position + 1);
    return {
      id: id(n),
      parentId: parent === null ? null : id(parent),
      universeKey,
      fr,
      mg,
      en,
      position,
    };
  });
}

/** La liste de référence, groupes puis feuilles, dans l'ordre d'affichage. */
export const CATEGORIES: readonly CategoryRef[] = [
  ...versRefs('mode', MODE),
  ...versRefs('beaute', BEAUTE),
];

const PAR_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
const PARENTS = new Set(CATEGORIES.map((c) => c.parentId).filter((p) => p !== null));

/** Une catégorie de la liste, ou `undefined`. */
export function categorie(id: string): CategoryRef | undefined {
  return PAR_ID.get(id);
}

/** RE-6 — une feuille de la liste, de cet univers : la seule où ranger un article. */
export function estFeuille(id: string, universeKey: string): boolean {
  const c = PAR_ID.get(id);
  return c !== undefined && c.universeKey === universeKey && !PARENTS.has(c.id);
}

/** Les catégories d'un univers (groupes et feuilles), dans l'ordre de la liste. */
export function categoriesDe(universeKey: string): CategoryRef[] {
  return CATEGORIES.filter((c) => c.universeKey === universeKey);
}

/** Le libellé dans la langue de l'écran (le serveur parle aussi anglais). */
export function libelleCategorie(c: Pick<CategoryRef, 'fr' | 'mg' | 'en'>, langue: string): string {
  return langue === 'mg' ? c.mg : langue === 'en' ? c.en : c.fr;
}

/** `GET /categories` — une catégorie telle que l'écran la reçoit. */
export const CategorySchema = z.object({
  id: z.uuid(),
  parentId: z.uuid().nullable(),
  universeKey: z.string(),
  fr: z.string(),
  mg: z.string(),
  en: z.string(),
  position: z.number().int(),
});
export type Category = z.infer<typeof CategorySchema>;

export const CategoryListSchema = z.object({ categories: z.array(CategorySchema) });
export type CategoryList = z.infer<typeof CategoryListSchema>;

export const PATHS = { categories: '/categories' } as const;
