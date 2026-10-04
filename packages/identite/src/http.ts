/**
 * L'appel HTTP des clients de domaine — F0.5, extrait de F0.11
 *
 * `AccountClient` (F0.11) avait écrit ces règles pour lui seul ; le profil
 * (F0.5) en a besoin à l'identique. **Une seule écriture**, parce que ces
 * règles sont exactement celles qu'un second exemplaire oublierait :
 *
 *   · la langue annoncée à chaque appel — le serveur traduit les messages ;
 *   · le jeton **lu à chaque appel**, jamais capturé : la rotation F0.2 le
 *     remplace pendant que le client vit ;
 *   · une clé d'idempotence neuve sur chaque écriture *(RB10)* ;
 *   · l'économie de données annoncée par en-tête *(F0.9)* ;
 *   · **hors ligne distingué d'une panne** : une requête qui ne part pas lève
 *     `Offline`, une réponse d'erreur lève `ApiRequestFailed` avec son statut.
 *
 * Le statut remonte avec l'enveloppe : un 5xx sans corps lisible ne doit pas
 * être pris pour un refus métier, et un 400 doit garder ses `champs`.
 */
import { HEADERS, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';

import { Offline } from './api.js';

/** L'enveloppe d'erreur telle que lue, ce que les domaines y ajoutent compris. */
export type ErrorEnvelope = Partial<ApiError> & { readonly blocages?: unknown };

/** Une réponse d'erreur de l'API, avec son statut. */
export class ApiRequestFailed extends Error {
  override readonly name = 'ApiRequestFailed';
  constructor(
    readonly status: number,
    /** L'enveloppe telle que lue — `null` si le corps n'était pas du JSON. */
    readonly body: ErrorEnvelope | null,
  ) {
    super(body?.message ?? `HTTP ${status}`);
  }
}

export interface ClientOptions {
  readonly base: string;
  readonly language?: Language;
  readonly token?: () => string | null;
  readonly fetch?: typeof fetch;
  readonly newKey?: () => string;
  readonly dataSaver?: boolean;
}

export type Caller = (method: string, path: string, body?: unknown) => Promise<unknown>;

/** Fabrique l'appel d'un client. Les options sont lues à chaque appel. */
export function createCaller(options: ClientOptions): Caller {
  // `.bind(globalThis)` : voir `api.ts` (« Illegal invocation » dans un navigateur).
  const f = options.fetch ?? globalThis.fetch.bind(globalThis);
  const newKey = options.newKey ?? (() => crypto.randomUUID());

  return async (method, path, body) => {
    const headers: Record<string, string> = {
      [HEADERS.language]: options.language ?? DEFAULT_LANGUAGE,
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = options.token?.();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (method !== 'GET') headers[HEADERS.idempotency] = newKey();
    if (options.dataSaver) headers[HEADERS.dataSaver] = '1';

    let response: Response;
    try {
      response = await f(`${options.base}${path}`, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } catch {
      throw new Offline('pas de connexion');
    }

    const read: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const enveloppe = read !== null && typeof read === 'object' ? (read as ErrorEnvelope) : null;
      throw new ApiRequestFailed(response.status, enveloppe);
    }
    return read;
  };
}
