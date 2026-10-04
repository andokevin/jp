/**
 * Les échantillons de couleur du profil acheteur — F0.5, design §2.7 et §4
 *
 * Douze couleurs nommées que tout le monde distingue. Les clés sont celles de
 * `COLORS` de `@jp/contracts` (`profile.ts`) ; ce paquet n'en dépend pas, et
 * c'est l'application mobile, qui dépend des deux, qui vérifie qu'elles
 * concordent.
 *
 * **Six échantillons sur douze sont sous 3:1 contre le fond blanc** : sans
 * contour, le blanc, le beige ou le jaune disparaîtraient. D'où
 * `SWATCH_RING` sur les douze — une seule règle, plutôt qu'une liste de
 * couleurs « claires » à tenir à la main.
 *
 * `check` dit de quelle couleur dessiner la coche sur l'échantillon choisi :
 * celle qui contraste le mieux. Un test la recalcule.
 */
import { COLORS } from './tokens.js';

export interface Swatch {
  readonly hex: string;
  /** `light` : coche blanche ; `dark` : coche `COLORS.text`. */
  readonly check: 'light' | 'dark';
}

export const SWATCHES = {
  noir: { hex: '#111111', check: 'light' },
  blanc: { hex: '#FFFFFF', check: 'dark' },
  gris: { hex: '#9CA3AF', check: 'dark' },
  beige: { hex: '#D9C4A1', check: 'dark' },
  marron: { hex: '#7A4A2A', check: 'light' },
  rouge: { hex: '#C62828', check: 'light' },
  rose: { hex: '#E8A0BF', check: 'dark' },
  orange: { hex: '#EF7D1A', check: 'dark' },
  jaune: { hex: '#F2CF3A', check: 'dark' },
  vert: { hex: '#2E7D32', check: 'light' },
  bleu: { hex: '#1F5FBF', check: 'light' },
  violet: { hex: '#6A1B9A', check: 'light' },
} as const satisfies Readonly<Record<string, Swatch>>;

/** L'anneau de 1 dp autour de chaque échantillon : 7,73:1 contre le fond. */
export const SWATCH_RING = COLORS.textSecondary;

/** La couleur réelle de la coche d'un échantillon. */
export function swatchCheckColor(s: Swatch): string {
  return s.check === 'light' ? COLORS.textInverse : COLORS.text;
}
