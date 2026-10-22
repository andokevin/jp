/**
 * Contrat — les mesures réelles d'un article (F1.18, RF-2, RF-5)
 *
 * Spec : docs/specs/F1.18-fiche-enrichie.md. **Sans essayage, les mesures
 * remplacent le fait de toucher le vêtement** (R-H4). Les points et leurs
 * bornes dépendent du GABARIT de la catégorie : une paire de chaussures n'a
 * pas de tour de poitrine.
 *
 * Ici et non dans l'API : l'écran de saisie montre les bons champs et refuse
 * à la frappe, et l'écran de l'acheteuse compare avec son profil sans rien
 * envoyer (D2).
 */
import { z } from 'zod';

/** Les points de mesure possibles, dans l'ordre d'affichage. */
export const MEASURE_KEYS = ['shoulders', 'chest', 'waist', 'hips', 'length'] as const;
export type MeasureKey = (typeof MEASURE_KEYS)[number];

export interface Borne {
  readonly min: number;
  readonly max: number;
}

/** RF-2 — les gabarits : leurs points et leurs bornes, en centimètres. */
export const GABARITS = {
  top: {
    shoulders: { min: 25, max: 70 },
    chest: { min: 50, max: 180 },
    waist: { min: 40, max: 180 },
    length: { min: 30, max: 200 },
  },
  bottom: {
    waist: { min: 40, max: 180 },
    hips: { min: 50, max: 200 },
    length: { min: 20, max: 130 },
  },
  child: {
    shoulders: { min: 10, max: 50 },
    chest: { min: 25, max: 120 },
    waist: { min: 20, max: 120 },
    length: { min: 10, max: 120 },
  },
  shoes: {
    // La semelle intérieure : ce qui se mesure sur une chaussure sans pied.
    length: { min: 8, max: 35 },
  },
} as const satisfies Record<string, Partial<Record<MeasureKey, Borne>>>;
export type Gabarit = keyof typeof GABARITS;

/**
 * RF-2 — le gabarit de chaque catégorie de référence (F1.7) qui se mesure.
 * Absente : pas de mesure (accessoires, beauté).
 */
const GABARIT_DE_CATEGORIE: Readonly<Record<string, Gabarit>> = {
  // Femme
  '01920000-0000-7000-8000-000000000102': 'top', // Robes
  '01920000-0000-7000-8000-000000000103': 'top', // Hauts
  '01920000-0000-7000-8000-000000000104': 'bottom', // Pantalons et jupes
  '01920000-0000-7000-8000-000000000105': 'top', // Ensembles
  '01920000-0000-7000-8000-000000000106': 'top', // Lingerie
  // Homme
  '01920000-0000-7000-8000-000000000112': 'top', // Chemises et t-shirts
  '01920000-0000-7000-8000-000000000113': 'bottom', // Pantalons
  '01920000-0000-7000-8000-000000000114': 'top', // Ensembles
  // Enfant
  '01920000-0000-7000-8000-000000000122': 'child', // Fille
  '01920000-0000-7000-8000-000000000123': 'child', // Garçon
  '01920000-0000-7000-8000-000000000124': 'child', // Bébé
  // Chaussures
  '01920000-0000-7000-8000-000000000132': 'shoes',
  '01920000-0000-7000-8000-000000000133': 'shoes',
  '01920000-0000-7000-8000-000000000134': 'shoes',
};

export function gabaritDe(categoryId: string | null | undefined): Gabarit | null {
  return categoryId ? (GABARIT_DE_CATEGORIE[categoryId] ?? null) : null;
}

/** Les points d'un gabarit, dans l'ordre d'affichage. */
export function pointsDe(g: Gabarit): readonly MeasureKey[] {
  return MEASURE_KEYS.filter((k) => k in GABARITS[g]);
}

/**
 * La forme : des centimètres entiers, positifs. Les BORNES dépendent de la
 * catégorie et se vérifient par `validerMesures` — le schéma seul ne connaît
 * pas la catégorie.
 */
const cm = z.number().int().min(1).max(300);
export const MeasurementsSchema = z
  .object({
    shoulders: cm,
    chest: cm,
    waist: cm,
    hips: cm,
    length: cm,
  })
  .partial()
  .strict();
export type Measurements = z.infer<typeof MeasurementsSchema>;

export type ProblemeMesure = 'hors_bornes' | 'non_applicable';

/**
 * RF-2 — `null` si tout va ; sinon `'sans_categorie'` (des mesures sans
 * catégorie qui se mesure), ou le problème de chaque point fautif.
 */
export function validerMesures(
  categoryId: string | null | undefined,
  mesures: Measurements | null | undefined,
): Partial<Record<MeasureKey, ProblemeMesure>> | 'sans_categorie' | null {
  const posees = mesures ? MEASURE_KEYS.filter((k) => mesures[k] !== undefined) : [];
  if (posees.length === 0) return null;
  const g = gabaritDe(categoryId);
  if (!g) return 'sans_categorie';
  const bornes: Partial<Record<MeasureKey, Borne>> = GABARITS[g];
  const fautes: Partial<Record<MeasureKey, ProblemeMesure>> = {};
  for (const k of posees) {
    const b = bornes[k];
    const v = mesures![k]!;
    if (!b) fautes[k] = 'non_applicable';
    else if (v < b.min || v > b.max) fautes[k] = 'hors_bornes';
  }
  return Object.keys(fautes).length > 0 ? fautes : null;
}

/** RF-3 — « mesuré » : au moins une mesure posée. */
export const estMesure = (m: Measurements | null | undefined): boolean =>
  !!m && MEASURE_KEYS.some((k) => m[k] !== undefined);

/** Revue — `{}` et `null` disent la même chose : aucune mesure. */
export const normaliser = (m: Measurements | null | undefined): Measurements | null =>
  estMesure(m) ? m! : null;

/** Deux jeux de mesures égaux point par point (aucune mesure = aucune mesure). */
export function memesMesures(
  a: Measurements | null | undefined,
  b: Measurements | null | undefined,
): boolean {
  return MEASURE_KEYS.every((k) => (a?.[k] ?? null) === (b?.[k] ?? null));
}

// ── La comparaison au profil (RF-5, D2) ─────────────────────────────────────

/** Les mesures du corps que le profil de l'acheteuse porte (F0.5). */
export interface MesuresCorps {
  readonly chest?: number | null;
  readonly waist?: number | null;
  readonly hips?: number | null;
}

/** RF-5 — l'aisance : un vêtement un peu plus grand que le corps est « proche ». */
export const ECART_PROCHE = { min: -2, max: 10 } as const;

export type Verdict = 'proche' | 'plus_petit' | 'plus_grand';

export interface LigneComparaison {
  readonly cle: 'chest' | 'waist' | 'hips';
  readonly article: number;
  readonly vous: number;
  readonly verdict: Verdict;
}

const verdictDe = (ecart: number): Verdict =>
  ecart < ECART_PROCHE.min ? 'plus_petit' : ecart > ECART_PROCHE.max ? 'plus_grand' : 'proche';

/**
 * RF-5 — chaque point commun à l'article et au profil (des TOURS : poitrine,
 * taille, hanches mesurées en entier), et le verdict
 * d'ensemble : « plus petit » si un point l'est (c'est le risque de retour),
 * sinon « proche » si tous le sont, sinon « plus grand ». `null` sans point
 * commun — pas de comparaison, pas d'erreur.
 */
export function comparerMesures(
  mesures: Measurements | null | undefined,
  corps: MesuresCorps | null | undefined,
  /**
   * Revue — le gabarit de l'article : un vêtement d'enfant ne se compare
   * pas au corps de l'acheteuse (elle achète pour un autre) — `null`.
   */
  gabarit?: Gabarit | null,
): { readonly verdict: Verdict; readonly lignes: readonly LigneComparaison[] } | null {
  if (!mesures || !corps || gabarit === 'child') return null;
  const lignes: LigneComparaison[] = [];
  for (const cle of ['chest', 'waist', 'hips'] as const) {
    const a = mesures[cle];
    const v = corps[cle];
    if (a === undefined || v === null || v === undefined) continue;
    lignes.push({ cle, article: a, vous: v, verdict: verdictDe(a - v) });
  }
  if (lignes.length === 0) return null;
  const verdict: Verdict = lignes.some((l) => l.verdict === 'plus_petit')
    ? 'plus_petit'
    : lignes.every((l) => l.verdict === 'proche')
      ? 'proche'
      : 'plus_grand';
  return { verdict, lignes };
}
