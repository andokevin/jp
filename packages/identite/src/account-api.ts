/**
 * Le client « Mon compte » — F0.11
 *
 * Mêmes règles que `VerificationClient` : clé d'idempotence sur les écritures,
 * langue annoncée, jeton **lu à chaque appel**, hors ligne distingué d'une
 * panne. Une différence, et elle est la raison d'être de ce fichier plutôt que
 * d'un appel de plus sur l'autre client :
 *
 *   **le statut HTTP remonte avec l'enveloppe.** L'écran de suppression doit
 *   distinguer quatre refus qui n'ont pas le même geste — 403 « prouvez votre
 *   identité » (on ouvre une modale et on rejoue), 409 « bloquée » (on
 *   redessine l'écran avec les blocages reçus), 404 « rien à annuler » (on
 *   rafraîchit sans alarmer), et le reste (on dit « réessayez »). Le `code` de
 *   l'enveloppe suffirait pour trois d'entre eux ; le statut est gardé pour que
 *   le quatrième cas — un 5xx sans corps lisible — ne soit pas pris pour un
 *   refus métier.
 */
import { account } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';

import { ApiRequestFailed, createCaller, type Caller, type ClientOptions } from './http.js';

/**
 * Une réponse d'erreur de l'API, avec son statut. Ce qui est levé par
 * `AccountClient` — c'est `ApiRequestFailed` de `http.ts`, sous le nom que
 * F0.11 lui a donné.
 */
export const AccountRequestFailed = ApiRequestFailed;
export type AccountRequestFailed = ApiRequestFailed;

export type AccountClientOptions = ClientOptions;

export class AccountClient {
  private readonly call: Caller;

  constructor(private readonly options: AccountClientOptions) {
    this.call = createCaller(options);
  }

  get language(): Language {
    return this.options.language ?? DEFAULT_LANGUAGE;
  }

  /** `GET /moi/compte` — état, conséquences, blocages. */
  async status(): Promise<account.AccountStatusResponse> {
    return this.parse(await this.call('GET', account.PATHS.compte));
  }

  /** `POST /moi/desactivation` — idempotent côté serveur. */
  async deactivate(): Promise<account.AccountStatusResponse> {
    return this.parse(await this.call('POST', account.PATHS.desactivation, {}));
  }

  /** `POST /moi/reactivation` — lève une suppression programmée avec elle. */
  async reactivate(): Promise<account.AccountStatusResponse> {
    return this.parse(await this.call('POST', account.PATHS.reactivation, {}));
  }

  /**
   * `POST /moi/suppression` — la saisie part **telle quelle**. Le serveur la
   * normalise avec la même fonction que le client *(`normaliserConfirmation`)* :
   * la nettoyer ici ferait qu'on ne saurait plus, en lisant un journal, ce que
   * la personne a réellement tapé.
   */
  async requestDeletion(confirmation: string): Promise<account.AccountStatusResponse> {
    return this.parse(await this.call('POST', account.PATHS.suppression, { confirmation }));
  }

  /** `DELETE /moi/suppression` — annuler dans les trente jours. */
  async cancelDeletion(): Promise<account.AccountStatusResponse> {
    return this.parse(await this.call('DELETE', account.PATHS.suppression));
  }

  private parse(raw: unknown): account.AccountStatusResponse {
    return account.AccountStatusResponseSchema.parse(raw);
  }
}
