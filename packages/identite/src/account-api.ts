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
import { HEADERS, account, auth, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';

import { Offline } from './api.js';

/** Une réponse d'erreur de l'API, avec son statut. Ce qui est levé par `AccountClient`. */
export class AccountRequestFailed extends Error {
  override readonly name = 'AccountRequestFailed';
  constructor(
    readonly status: number,
    /** L'enveloppe telle que lue — `null` si le corps n'était pas du JSON. */
    readonly body: (Partial<ApiError> & { readonly blocages?: unknown }) | null,
  ) {
    super(body?.message ?? `HTTP ${status}`);
  }
}

export interface AccountClientOptions {
  readonly base: string;
  readonly language?: Language;
  readonly token?: () => string | null;
  readonly fetch?: typeof fetch;
  readonly newKey?: () => string;
  readonly dataSaver?: boolean;
}

export class AccountClient {
  private readonly f: typeof fetch;
  private readonly newKey: () => string;

  constructor(private readonly options: AccountClientOptions) {
    // `.bind(globalThis)` : voir `api.ts` (« Illegal invocation » dans un navigateur).
    this.f = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.newKey = options.newKey ?? (() => crypto.randomUUID());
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

  /**
   * `POST /identite/reverifier` — la preuve d'identité *(F0.2, RG-12)*.
   * Rend la fin de la fenêtre de confiance ; l'appelant n'en fait rien d'autre
   * que rejouer la requête qui l'a réclamée.
   */
  async reverify(body: auth.ReverifySchema): Promise<auth.ReverifyResponse> {
    return auth.ReverifyResponseSchema.parse(await this.call('POST', '/identite/reverifier', body));
  }

  /**
   * Demande un code par courriel, pour un compte sans mot de passe *(RG-12)*.
   * Même route que la connexion, avec la finalité `reverify`.
   */
  async requestReverifyCode(email: string): Promise<auth.OtpResponse> {
    return auth.OtpResponseSchema.parse(
      await this.call('POST', '/identite/otp/emettre', { email, purpose: 'reverify' }),
    );
  }

  private parse(raw: unknown): account.AccountStatusResponse {
    return account.AccountStatusResponseSchema.parse(raw);
  }

  private async call(method: string, path: string, body?: unknown): Promise<unknown> {
    const headers: Record<string, string> = { [HEADERS.language]: this.language };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = this.options.token?.();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (method !== 'GET') headers[HEADERS.idempotency] = this.newKey();
    if (this.options.dataSaver) headers[HEADERS.dataSaver] = '1';

    let response: Response;
    try {
      response = await this.f(`${this.options.base}${path}`, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } catch {
      throw new Offline('pas de connexion');
    }

    const read: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const enveloppe =
        read !== null && typeof read === 'object'
          ? (read as Partial<ApiError> & { blocages?: unknown })
          : null;
      throw new AccountRequestFailed(response.status, enveloppe);
    }
    return read;
  }
}
