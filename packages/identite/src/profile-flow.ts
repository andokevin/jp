/**
 * Le profil acheteur, sans réseau ni React — F0.5
 *
 * Réducteur et lectures pures, comme `account-flow.ts` : tout ce que l'écran
 * décide se teste ici, sans rendu.
 *
 * **Deux copies du formulaire** : `server`, la dernière réponse du serveur, et
 * le brouillon (`draft` + `measureText`). Le bouton « Enregistrer » s'allume
 * quand elles diffèrent — c'est toute la règle, et elle remplace un drapeau
 * « modifié » qu'il faudrait penser à remettre à zéro à chaque chemin.
 *
 * Les mesures restent du **texte** tant qu'on les tape : « 7 » en route vers
 * « 74 » n'est pas une erreur à afficher, et un nombre ne saurait pas dire
 * « vide ». Elles ne deviennent des nombres qu'à l'envoi.
 */
import { profile } from '@jp/contracts';

import { Offline } from './api.js';
import { ApiRequestFailed } from './http.js';
import type { ScreenLanguage } from './labels.js';
import { PROFILE_LABELS } from './profile-labels.js';
import { fill } from './verification-labels.js';

// ═══════════════════════════════════════════════════════════════════════════
// Les sections, dans l'ordre de l'écran
// ═══════════════════════════════════════════════════════════════════════════

export type ProfileSection = 'sizes' | 'measures' | 'morphology' | 'budget' | 'styles' | 'colors';
export const PROFILE_SECTIONS: readonly ProfileSection[] = [
  'sizes',
  'measures',
  'morphology',
  'budget',
  'styles',
  'colors',
];

export type MeasureKey = keyof profile.BuyerProfile['mesures'];
export const MEASURE_KEYS: readonly MeasureKey[] = ['poitrine', 'taille', 'hanches'];

/** Le champ d'un refus 400 (`champs` du serveur) → la section qui l'affiche. */
export function sectionOfField(champ: string): ProfileSection | null {
  switch (champ.split('.')[0]) {
    case 'tailleHaut':
    case 'tailleBas':
    case 'pointure':
      return 'sizes';
    case 'mesures':
      return 'measures';
    case 'morphologie':
      return 'morphology';
    case 'budget':
      return 'budget';
    case 'styles':
      return 'styles';
    case 'couleurs':
      return 'colors';
    default:
      return null;
  }
}

const dansLOrdre = (sections: Iterable<ProfileSection>): ProfileSection[] => {
  const vues = new Set(sections);
  return PROFILE_SECTIONS.filter((s) => vues.has(s));
};

// ═══════════════════════════════════════════════════════════════════════════
// Les refus, classés par réaction de l'écran
// ═══════════════════════════════════════════════════════════════════════════

export type ProfileFailure =
  | { readonly kind: 'offline' }
  /** Un 400 qui nomme ses champs : l'écran va à la première section fautive. */
  | { readonly kind: 'invalid'; readonly sections: readonly ProfileSection[] }
  | { readonly kind: 'other'; readonly message: string };

export function profileFailureOf(error: unknown): ProfileFailure {
  if (error instanceof Offline) return { kind: 'offline' };
  if (!(error instanceof ApiRequestFailed)) return { kind: 'other', message: '' };
  if (error.status === 400 && error.body?.champs) {
    const sections = dansLOrdre(
      Object.keys(error.body.champs)
        .map(sectionOfField)
        .filter((s): s is ProfileSection => s !== null),
    );
    if (sections.length > 0) return { kind: 'invalid', sections };
  }
  return { kind: 'other', message: error.body?.message ?? '' };
}

// ═══════════════════════════════════════════════════════════════════════════
// Les mesures, du texte au nombre
// ═══════════════════════════════════════════════════════════════════════════

/** Vide → `null` ; un entier dans les bornes → lui ; le reste → `'invalid'`. */
export function readMeasure(text: string): number | null | 'invalid' {
  const t = text.trim();
  if (t === '') return null;
  if (!/^\d{1,3}$/u.test(t)) return 'invalid';
  const n = Number(t);
  return n >= profile.MEASURE_MIN_CM && n <= profile.MEASURE_MAX_CM ? n : 'invalid';
}

export type MeasureText = Readonly<Record<MeasureKey, string>>;

const texteDe = (m: profile.BuyerProfile['mesures']): MeasureText => ({
  poitrine: m.poitrine === null ? '' : String(m.poitrine),
  taille: m.taille === null ? '' : String(m.taille),
  hanches: m.hanches === null ? '' : String(m.hanches),
});

// ═══════════════════════════════════════════════════════════════════════════
// Le budget : cinq tranches, et ce qui n'en est pas une
// ═══════════════════════════════════════════════════════════════════════════

export interface BudgetRange {
  readonly min: number;
  readonly max: number;
}

/** Les tranches du design §2.5. Changer une borne ne demande aucune migration. */
export const BUDGET_RANGES: readonly BudgetRange[] = [
  { min: 0, max: 20_000 },
  { min: 20_000, max: 50_000 },
  { min: 50_000, max: 100_000 },
  { min: 100_000, max: 200_000 },
  { min: 200_000, max: profile.BUDGET_MAX },
];

/**
 * Quelle ligne cocher : l'indice d'une tranche, `'custom'` pour une fourchette
 * enregistrée qui n'en est pas une (posée par le quiz F17.9, par exemple —
 * elle s'affiche au lieu de disparaître), ou `null`.
 */
export function budgetChoice(budget: profile.BuyerProfile['budget']): number | 'custom' | null {
  if (budget === null) return null;
  const i = BUDGET_RANGES.findIndex((r) => r.min === budget.min && r.max === budget.max);
  return i >= 0 ? i : 'custom';
}

/** Le libellé d'une ligne de budget, montants formatés par l'appelant (`@jp/money`). */
export function budgetLabel(
  language: ScreenLanguage,
  range: BudgetRange,
  formatAmount: (ariary: number) => string,
  custom = false,
): string {
  const t = PROFILE_LABELS[language];
  const v = { min: formatAmount(range.min), max: formatAmount(range.max) };
  if (custom) return fill(t.budgetCustom, v);
  if (range.min === 0) return fill(t.budgetBelow, v);
  if (range.max === profile.BUDGET_MAX) return fill(t.budgetAbove, v);
  return fill(t.budgetBetween, v);
}

// ═══════════════════════════════════════════════════════════════════════════
// L'état et ses transitions
// ═══════════════════════════════════════════════════════════════════════════

/** Le brouillon, sans les mesures : elles vivent en texte à côté. */
export type DraftProfile = Omit<profile.BuyerProfile, 'mesures'>;

export type ProfileNotice = 'saved' | 'colors-max' | 'invalid';

export interface ProfileState {
  /** La dernière réponse du serveur — lecture ou enregistrement. `null` avant la première. */
  readonly server: profile.BuyerProfileResponse | null;
  readonly draft: DraftProfile;
  readonly measureText: MeasureText;
  /** Une mesure quittée au moins une fois : son erreur peut s'afficher. */
  readonly measureTouched: Readonly<Record<MeasureKey, boolean>>;
  /** Un envoi a été tenté : toutes les erreurs s'affichent, touchées ou non. */
  readonly attempted: boolean;
  readonly loading: boolean;
  /** Le chargement a échoué ET on n'a rien à montrer. */
  readonly loadFailed: boolean;
  readonly offline: boolean;
  readonly saving: boolean;
  readonly failure: ProfileFailure | null;
  /** Ce qu'une région vivante doit annoncer, une fois. */
  readonly notice: ProfileNotice | null;
}

const sansMesures = ({ mesures: _m, ...reste }: profile.BuyerProfile): DraftProfile => reste;

const AUCUNE_TOUCHE = { poitrine: false, taille: false, hanches: false } as const;

export const initialProfileState: ProfileState = {
  server: null,
  draft: sansMesures(profile.EMPTY_PROFILE),
  measureText: texteDe(profile.EMPTY_PROFILE.mesures),
  measureTouched: AUCUNE_TOUCHE,
  attempted: false,
  loading: true,
  loadFailed: false,
  offline: false,
  saving: false,
  failure: null,
  notice: null,
};

export type ProfileEvent =
  | { readonly type: 'load-start' }
  | { readonly type: 'load-ok'; readonly response: profile.BuyerProfileResponse }
  | { readonly type: 'load-failed'; readonly failure: ProfileFailure }
  /** Une lecture revenue après un enregistrement : périmée, jetée. */
  | { readonly type: 'load-dropped' }
  | { readonly type: 'offline' }
  | { readonly type: 'online' }
  | {
      readonly type: 'pick-size';
      readonly line: 'tailleHaut' | 'tailleBas';
      readonly band: profile.SizeBand;
    }
  | { readonly type: 'pick-shoe'; readonly size: number }
  | { readonly type: 'pick-morphology'; readonly value: profile.Morphology }
  | { readonly type: 'pick-budget'; readonly range: BudgetRange }
  | { readonly type: 'toggle-style'; readonly style: profile.Style }
  | { readonly type: 'toggle-color'; readonly color: profile.Color }
  | { readonly type: 'type-measure'; readonly key: MeasureKey; readonly text: string }
  | { readonly type: 'blur-measure'; readonly key: MeasureKey }
  /** « Enregistrer » avec une mesure fausse : rien ne part. */
  | { readonly type: 'save-blocked' }
  | { readonly type: 'save-start' }
  | { readonly type: 'saved'; readonly response: profile.BuyerProfileResponse }
  | { readonly type: 'save-failed'; readonly failure: ProfileFailure }
  | { readonly type: 'notice-read' };

/** Toucher à nouveau la valeur choisie la retire : c'est le retour à « non renseigné ». */
const basculer = <T>(actuelle: T | null, touchee: T): T | null =>
  actuelle === touchee ? null : touchee;

const avecOuSans = <T>(liste: readonly T[], v: T): T[] =>
  liste.includes(v) ? liste.filter((x) => x !== v) : [...liste, v];

/** La réponse devient la référence ET le brouillon. */
function adopter(state: ProfileState, response: profile.BuyerProfileResponse): ProfileState {
  return {
    ...state,
    server: response,
    draft: sansMesures(response.profil),
    measureText: texteDe(response.profil.mesures),
    measureTouched: AUCUNE_TOUCHE,
    attempted: false,
  };
}

export function reduceProfile(state: ProfileState, event: ProfileEvent): ProfileState {
  switch (event.type) {
    case 'load-start':
      return { ...state, loading: true };
    case 'load-ok': {
      // Une réponse reçue prouve le réseau. **Un brouillon en cours n'est pas
      // écrasé** : une relecture au retour du réseau ne doit pas effacer ce que
      // la personne vient de toucher. Seule la référence change.
      const base = { ...state, loading: false, loadFailed: false, offline: false };
      return isDirty(state) && state.server !== null
        ? { ...base, server: event.response }
        : adopter(base, event.response);
    }
    case 'load-failed':
      return {
        ...state,
        loading: false,
        loadFailed: state.server === null,
        offline: event.failure.kind === 'offline' ? true : state.offline,
      };
    case 'load-dropped':
      return { ...state, loading: false };
    case 'offline':
      return { ...state, offline: true };
    case 'online':
      return { ...state, offline: false };
    case 'pick-size':
      return {
        ...state,
        draft: { ...state.draft, [event.line]: basculer(state.draft[event.line], event.band) },
      };
    case 'pick-shoe':
      return {
        ...state,
        draft: { ...state.draft, pointure: basculer(state.draft.pointure, event.size) },
      };
    case 'pick-morphology':
      return {
        ...state,
        draft: { ...state.draft, morphologie: basculer(state.draft.morphologie, event.value) },
      };
    case 'pick-budget': {
      const actuel = state.draft.budget;
      const meme =
        actuel !== null && actuel.min === event.range.min && actuel.max === event.range.max;
      return {
        ...state,
        draft: {
          ...state.draft,
          budget: meme ? null : { min: event.range.min, max: event.range.max },
        },
      };
    }
    case 'toggle-style':
      return {
        ...state,
        draft: { ...state.draft, styles: avecOuSans(state.draft.styles, event.style) },
      };
    case 'toggle-color': {
      const ajout = !state.draft.couleurs.includes(event.color);
      // Au-delà de cinq, rien ne se coche : on le dit, on ne retire pas une
      // couleur choisie avant pour faire de la place.
      if (ajout && state.draft.couleurs.length >= profile.COLORS_MAX) {
        return { ...state, notice: 'colors-max' };
      }
      return {
        ...state,
        draft: { ...state.draft, couleurs: avecOuSans(state.draft.couleurs, event.color) },
      };
    }
    case 'type-measure':
      return { ...state, measureText: { ...state.measureText, [event.key]: event.text } };
    case 'blur-measure':
      return { ...state, measureTouched: { ...state.measureTouched, [event.key]: true } };
    case 'save-blocked':
      return { ...state, attempted: true, notice: 'invalid' };
    case 'save-start':
      return { ...state, saving: true, failure: null, attempted: true };
    case 'saved':
      return {
        ...adopter(state, event.response),
        saving: false,
        offline: false,
        failure: null,
        notice: 'saved',
      };
    case 'save-failed':
      return {
        ...state,
        saving: false,
        failure: event.failure,
        offline: event.failure.kind === 'offline' ? true : state.offline,
        notice: event.failure.kind === 'invalid' ? 'invalid' : state.notice,
      };
    case 'notice-read':
      return { ...state, notice: null };
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// Les lectures de l'écran
// ═══════════════════════════════════════════════════════════════════════════

/** Le formulaire tel qu'il partirait, et les mesures qui l'en empêchent. */
export function submittable(state: ProfileState): {
  readonly profil: profile.BuyerProfile;
  readonly invalid: readonly MeasureKey[];
} {
  const invalid: MeasureKey[] = [];
  const mesures = { poitrine: null, taille: null, hanches: null } as {
    -readonly [K in MeasureKey]: number | null;
  };
  for (const k of MEASURE_KEYS) {
    const v = readMeasure(state.measureText[k]);
    if (v === 'invalid') invalid.push(k);
    else mesures[k] = v;
  }
  return { profil: { ...state.draft, mesures }, invalid };
}

const memeEnsemble = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|');

/**
 * Deux profils disent-ils la même chose ? Champ par champ, et les listes comme
 * des ensembles : retirer un style puis le remettre ne rend pas le formulaire
 * « modifié ».
 */
export function sameProfile(a: profile.BuyerProfile, b: profile.BuyerProfile): boolean {
  return (
    a.tailleHaut === b.tailleHaut &&
    a.tailleBas === b.tailleBas &&
    a.pointure === b.pointure &&
    a.morphologie === b.morphologie &&
    a.budget?.min === b.budget?.min &&
    a.budget?.max === b.budget?.max &&
    memeEnsemble(a.styles, b.styles) &&
    memeEnsemble(a.couleurs, b.couleurs) &&
    memeEnsemble(a.categories, b.categories) &&
    a.mesures.poitrine === b.mesures.poitrine &&
    a.mesures.taille === b.mesures.taille &&
    a.mesures.hanches === b.mesures.hanches
  );
}

/** Le brouillon diffère de la dernière réponse. Une mesure fausse est un changement. */
export function isDirty(state: ProfileState): boolean {
  if (state.server === null) return false;
  const { profil, invalid } = submittable(state);
  return invalid.length > 0 || !sameProfile(profil, state.server.profil);
}

/** Le bouton « Enregistrer » est allumé. */
export function canSave(state: ProfileState): boolean {
  return isDirty(state) && !state.offline && !state.saving;
}

/** Les mesures dont l'erreur s'affiche : quittées une fois, ou après un envoi tenté. */
export function measureErrors(state: ProfileState): readonly MeasureKey[] {
  return submittable(state).invalid.filter((k) => state.attempted || state.measureTouched[k]);
}

/** Les sections fautives, dans l'ordre de l'écran — la première reçoit le focus. */
export function invalidSections(state: ProfileState): readonly ProfileSection[] {
  const locales: ProfileSection[] = submittable(state).invalid.length > 0 ? ['measures'] : [];
  const serveur = state.failure?.kind === 'invalid' ? state.failure.sections : [];
  return state.attempted ? dansLOrdre([...locales, ...serveur]) : [];
}
