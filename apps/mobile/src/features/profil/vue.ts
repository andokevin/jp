/**
 * Le profil acheteur, côté écran mais sans React — F0.5
 *
 * Ce qui se décide en dessinant : la mise en rangées des grilles, les noms lus
 * par le lecteur d'écran, les silhouettes. Testé dans `profil.test.ts`.
 */
import { profile } from '@jp/contracts';
import { PROFILE_LABELS, type ScreenLanguage } from '@jp/identite';

/** Les pointures proposées, dans l'ordre : 34 à 48 *(spec §2)*. */
export const POINTURES: readonly number[] = Array.from(
  { length: profile.SHOE_SIZE_MAX - profile.SHOE_SIZE_MIN + 1 },
  (_, i) => profile.SHOE_SIZE_MIN + i,
);

/** Une liste en rangées de `n` — les grilles du design §2.2 (4 bandes, 5 pointures). */
export function rangees<T>(liste: readonly T[], n: number): T[][] {
  const r: T[][] = [];
  for (let i = 0; i < liste.length; i += n) r.push(liste.slice(i, i + n));
  return r;
}

/**
 * Les silhouettes du design §2.4 : des formes géométriques simples, pas des
 * corps. Dans une boîte de 60 × 100, épaules en haut, hanches en bas — c'est
 * la proportion qui se lit, rien d'autre.
 */
export const SILHOUETTES: Readonly<
  Record<profile.Morphology, { readonly lettre: string; readonly d: string }>
> = {
  hourglass: { lettre: 'X', d: 'M12 10 L48 10 L34 50 L48 90 L12 90 L26 50 Z' },
  pear: { lettre: 'A', d: 'M22 10 L38 10 L50 90 L10 90 Z' },
  inverted_triangle: { lettre: 'V', d: 'M8 10 L52 10 L38 90 L22 90 Z' },
  rectangle: { lettre: 'H', d: 'M16 10 L44 10 L44 90 L16 90 Z' },
  round: { lettre: 'O', d: 'M30 10 C56 10 58 90 30 90 C2 90 4 10 30 10 Z' },
};

/**
 * Le nom lu par le lecteur d'écran pour une silhouette : le nom, puis la
 * lettre — « Ronde, lettre O ». Jamais le seul dessin.
 */
export function nomSilhouette(langue: ScreenLanguage, m: profile.Morphology): string {
  return `${PROFILE_LABELS[langue].morphologies[m]}, ${SILHOUETTES[m].lettre}`;
}
