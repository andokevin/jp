/**
 * Le client du profil acheteur — F0.5
 *
 * Deux appels, et l'appel HTTP de `http.ts` : langue, jeton lu à chaque
 * requête, clé d'idempotence, hors ligne distingué d'une panne. Les réponses
 * sont validées par le contrat : un champ inconnu ou une valeur hors liste ne
 * passe pas jusqu'à l'écran.
 */
import { profile } from '@jp/contracts';

import { createCaller, type Caller, type ClientOptions } from './http.js';

export type ProfileClientOptions = ClientOptions;

export class ProfileClient {
  private readonly call: Caller;

  constructor(options: ProfileClientOptions) {
    this.call = createCaller(options);
  }

  /** `GET /moi/profil` — le profil, prénom et photo compris. */
  async status(): Promise<profile.BuyerProfileResponse> {
    return profile.BuyerProfileResponseSchema.parse(await this.call('GET', profile.PATHS.profil));
  }

  /** `PUT /moi/profil` — remplace le profil entier ; rend ce que le serveur a écrit. */
  async save(p: profile.BuyerProfile): Promise<profile.BuyerProfileResponse> {
    return profile.BuyerProfileResponseSchema.parse(
      await this.call('PUT', profile.PATHS.profil, p),
    );
  }
}
