/**
 * Le message d'un échec, pour l'écran — F1.1
 *
 * Le serveur traduit lui-même ses refus (F0.1) : on affiche son message tel
 * quel. Hors ligne, la phrase de l'écran ; sinon, une phrase qui dit quoi
 * faire, jamais « une erreur est survenue ».
 */
import { ApiRequestFailed, Offline } from '@jp/identite';

import type { LibellesArticle } from './libelles.js';

export function messageErreur(l: LibellesArticle, e: unknown): string {
  if (e instanceof Offline) return l.horsLigne;
  if (e instanceof ApiRequestFailed && e.body?.message) return e.body.message;
  return l.erreurInconnue;
}

/** L'échec est-il dû au réseau ? Une photo échouée hors ligne se renverra seule. */
export function estHorsLigne(e: unknown): boolean {
  return e instanceof Offline;
}
