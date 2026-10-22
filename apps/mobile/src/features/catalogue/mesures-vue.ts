/**
 * F1.18 — la saisie des mesures, sans écran : le texte tapé → des
 * centimètres, et ce qui cloche, avec la même fonction que le serveur
 * (`measure.validerMesures`). L'écran refuse à la frappe (design §2).
 */
import { measure } from '@jp/contracts';

/** Ce que la vendeuse a tapé, point par point (texte : la saisie en cours). */
export type SaisieMesures = Partial<Record<measure.MeasureKey, string>>;

export function depuisMesures(m: measure.Measurements | null | undefined): SaisieMesures {
  const s: SaisieMesures = {};
  if (!m) return s;
  for (const k of measure.MEASURE_KEYS) if (m[k] !== undefined) s[k] = String(m[k]);
  return s;
}

/** Les chiffres seulement, trois au plus : « 92 cm » → « 92 ». */
export const saisieCm = (texte: string) => texte.replace(/\D/g, '').slice(0, 3);

export interface LectureMesures {
  /**
   * Revue — des points tapés que le gabarit de la catégorie n'a pas : ils
   * ne partiront pas (l'écran le dit avant l'enregistrement).
   */
  readonly perdus: readonly measure.MeasureKey[];
  /** `null` : aucune mesure (effacer). */
  readonly mesures: measure.Measurements | null;
  /** Les points fautifs pour la catégorie choisie ; vide : tout va. */
  readonly fautes: Partial<Record<measure.MeasureKey, measure.ProblemeMesure>>;
  /** Des mesures tapées sans catégorie qui se mesure. */
  readonly sansCategorie: boolean;
}

/**
 * La saisie lue pour la catégorie : seuls les points du gabarit comptent
 * (une valeur restée d'une autre catégorie n'est pas envoyée), et ils sont
 * validés comme le serveur les validera.
 */
export function lireMesures(saisie: SaisieMesures, categoryId: string | null): LectureMesures {
  const g = measure.gabaritDe(categoryId);
  const points = g ? measure.pointsDe(g) : [];
  const m: measure.Measurements = {};
  for (const k of points) {
    const t = saisie[k]?.trim();
    if (t) m[k] = Number(t);
  }
  const tapes = measure.MEASURE_KEYS.filter((k) => saisie[k]?.trim());
  const perdus = tapes.filter((k) => !points.includes(k));
  if (!g) return { mesures: null, fautes: {}, sansCategorie: tapes.length > 0, perdus };
  const p = measure.validerMesures(categoryId, m);
  return {
    perdus,
    mesures: measure.normaliser(m),
    fautes: p && p !== 'sans_categorie' ? p : {},
    sansCategorie: false,
  };
}

/** La saisie peut partir : aucune faute (une saisie sans catégorie n'est simplement pas envoyée). */
export const mesuresValides = (l: LectureMesures) => Object.keys(l.fautes).length === 0;
