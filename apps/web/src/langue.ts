/**
 * La langue du web — F0.8
 *
 * Même décision que le mobile (`initialScreenLanguage` de `@jp/identite`) :
 * un choix mémorisé l'emporte, sinon la langue du navigateur si c'est du
 * malgache ou du français, sinon le malgache (RL-2, RL-3).
 *
 * `localStorage` peut lever (navigation privée de certains navigateurs, cookies
 * bloqués) : on avale l'erreur. Un choix non mémorisé coûte un appui au
 * prochain passage ; une page blanche coûterait la visite.
 */
import { initialScreenLanguage, type ScreenLanguage } from '@jp/identite';

export const CLE_LANGUE = 'jp.preference.langue';

export function langueAuDemarrage(
  navigateur: readonly string[] = globalThis.navigator?.languages ?? [],
  stockage?: Pick<Storage, 'getItem'>,
): ScreenLanguage {
  let memorisee: string | null = null;
  try {
    // L'ACCÈS à `localStorage` peut lever lui-même (Safari cookies bloqués,
    // iframe isolée) : il est fait ici, dans le `try`, jamais en valeur par
    // défaut d'un paramètre — sinon la page resterait blanche.
    memorisee = (stockage ?? globalThis.localStorage)?.getItem(CLE_LANGUE) ?? null;
  } catch {
    memorisee = null;
  }
  return initialScreenLanguage(navigateur, memorisee);
}

export function memoriserLangue(l: ScreenLanguage, stockage?: Pick<Storage, 'setItem'>): void {
  try {
    (stockage ?? globalThis.localStorage)?.setItem(CLE_LANGUE, l);
  } catch {
    // Voir l'en-tête : un choix non mémorisé n'est pas une panne.
  }
}
