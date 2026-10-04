/**
 * L'économie de données — F0.9, sans écran
 *
 * Trois décisions pures et un client :
 *   · `isSlowNetwork` — le réseau est-il lent (RE-5) ;
 *   · `bannerVisible` — le bandeau « Connexion lente » doit-il se montrer
 *     (RE-3, RE-4) ;
 *   · `syncStamp` / `needsSync` — faut-il (re)copier la valeur sur le compte
 *     (RE-6) ;
 *   · `DataSaverClient.save` — `PUT /moi/economie-donnees`.
 */
import { settings } from '@jp/contracts';

import { createCaller, type ClientOptions } from './http.js';

/** La part de l'état NetInfo dont dépend la décision. */
export interface NetworkDetails {
  readonly type?: string | null;
  readonly details?: { readonly cellularGeneration?: string | null } | null;
}

/**
 * Lent = cellulaire `2g` ou `3g` (RE-5).
 *
 * Pas de mesure de débit : elle dépenserait les données qu'on cherche à
 * économiser. Le Wi-Fi n'est jamais « lent » par cette règle — un Wi-Fi saturé
 * ne se voit pas sans mesurer, et le déclarer lent par défaut ferait apparaître
 * le bandeau chez tout le monde.
 */
export function isSlowNetwork(etat: NetworkDetails): boolean {
  if (etat.type !== 'cellular') return false;
  const g = etat.details?.cellularGeneration;
  return g === '2g' || g === '3g';
}

/** La croix fait taire le bandeau 24 heures, pas pour toujours (RE-4). */
export const DATA_SAVER_BANNER_SILENCE_MS = 24 * 60 * 60 * 1000;

export function bannerVisible(p: {
  readonly actif: boolean;
  readonly horsLigne: boolean;
  readonly lent: boolean;
  /** Échéance du silence posé par la croix, en ms — `null` si jamais tu. */
  readonly tuJusquA: number | null;
  readonly maintenant: number;
}): boolean {
  if (p.actif || p.horsLigne || !p.lent) return false;
  return p.tuJusquA === null || p.maintenant >= p.tuJusquA;
}

/**
 * La marque de la dernière copie réussie : le compte ET la valeur. Liée au
 * compte : sur un téléphone passé d'une personne à une autre, la copie faite
 * pour la première ne dispense pas de copier pour la seconde.
 */
export function syncStamp(compte: string, actif: boolean): string {
  return `${compte}:${actif ? '1' : '0'}`;
}

/** Faut-il envoyer ? Oui si la dernière copie réussie n'est pas celle-ci. */
export function needsSync(compte: string | null, actif: boolean, derniere: string | null): boolean {
  if (compte === null) return false;
  return derniere !== syncStamp(compte, actif);
}

export class DataSaverClient {
  private readonly call: ReturnType<typeof createCaller>;

  constructor(options: ClientOptions) {
    this.call = createCaller(options);
  }

  async save(actif: boolean): Promise<settings.DataSaverResponse> {
    return settings.DataSaverResponseSchema.parse(
      await this.call('PUT', settings.PATHS.economie, { actif }),
    );
  }
}
