/**
 * Le choix de langue — F0.8, sans écran
 *
 * Deux décisions pures et un client :
 *
 *   · `initialScreenLanguage` — quelle langue au lancement (RL-2, RL-3) ;
 *   · `syncAfter` — que devient l'envoi au compte après une réponse (RL-4,
 *     RL-6) ;
 *   · `LanguageClient.save` — `PUT /moi/langue`.
 *
 * Le fournisseur de chaque application (mobile : `noyau/LangueContexte.tsx`)
 * tient l'état et l'appareil ; les règles sont ici, une fois.
 */
import { settings } from '@jp/contracts';

import { Offline } from './api.js';
import { ApiRequestFailed, createCaller, type ClientOptions } from './http.js';
import { SCREEN_LANGUAGES, type ScreenLanguage } from './labels.js';

/** Une chaîne lue dans un magasin est-elle une langue d'écran ? */
export function isScreenLanguage(v: unknown): v is ScreenLanguage {
  return typeof v === 'string' && (SCREEN_LANGUAGES as readonly string[]).includes(v);
}

/**
 * La langue au lancement.
 *
 * 1. Un choix **mémorisé** l'emporte toujours (RL-3).
 * 2. Sinon, la première des étiquettes de l'appareil (dans son ordre de
 *    préférence) qui est du malgache ou du français.
 * 3. Sinon — anglais, autre, rien — **le malgache** (RL-2).
 *
 * Ce n'est PAS `languageFromHeader` de `@jp/i18n` : lui retombe sur le
 * français, parce qu'il répond à une autre question — que rendre à un en-tête
 * illisible, pour n'importe quel client. Ici on choisit pour une personne,
 * sur un téléphone malgache souvent réglé en anglais.
 */
export function initialScreenLanguage(
  etiquettesAppareil: readonly string[],
  memorisee: string | null,
): ScreenLanguage {
  if (isScreenLanguage(memorisee)) return memorisee;
  for (const e of etiquettesAppareil) {
    const code = e.trim().toLowerCase().slice(0, 2);
    if (isScreenLanguage(code)) return code;
  }
  return 'mg';
}

/**
 * L'état de l'envoi au compte.
 *   · `idle` — rien à envoyer (ou déjà envoyé) ;
 *   · `pending` — le choix attend le réseau (hors ligne) ;
 *   · `failed` — le serveur a refusé ou est tombé : « Réessayer ».
 */
export type LanguageSync = 'idle' | 'pending' | 'failed';

/**
 * Après un envoi, l'état suivant.
 *
 * **Un 401 abandonne l'envoi**, il ne le garde pas pour après la connexion :
 * rejouer un choix fait sur ce téléphone dans le compte de la personne qui se
 * connectera ensuite — peut-être une autre — écraserait la langue de ses
 * factures *(spec §2, « un téléphone prêté »)*.
 */
export function syncAfter(error: unknown | null): LanguageSync {
  if (error === null) return 'idle';
  if (error instanceof Offline) return 'pending';
  if (error instanceof ApiRequestFailed && error.status === 401) return 'idle';
  return 'failed';
}

export class LanguageClient {
  private readonly call: ReturnType<typeof createCaller>;

  constructor(options: ClientOptions) {
    this.call = createCaller(options);
  }

  /** `PUT /moi/langue` — idempotent : rejouer la dernière valeur suffit. */
  async save(langue: ScreenLanguage): Promise<settings.LanguageResponse> {
    return settings.LanguageResponseSchema.parse(
      await this.call('PUT', settings.PATHS.langue, { langue }),
    );
  }
}
