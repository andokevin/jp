/**
 * Le client de vérification — F0.6
 *
 * Trois appels, partagés par les deux applications. Il reprend les trois
 * règles d'`IdentityClient` — clé d'idempotence sur les écritures, langue
 * annoncée au serveur, hors ligne distingué d'une panne — et en ajoute une
 * quatrième qui lui est propre :
 *
 *   **le jeton est lu à chaque appel, jamais capturé à la construction.** Une
 *   vérification traverse une sortie vers le navigateur et un retour, parfois
 *   plusieurs minutes plus tard ; entre-temps le jeton d'accès a pu tourner
 *   *(F0.2, quinze minutes)*. Un client qui aurait gardé une copie enverrait
 *   un jeton mort au retour — et l'écran annoncerait une session expirée à
 *   quelqu'un de parfaitement connecté.
 */
import { HEADERS, verification, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';

import { Offline } from './api.js';

export interface VerificationClientOptions {
  readonly base: string;
  readonly language?: Language;
  /**
   * Rend le jeton d'accès courant, ou `null`. Appelée **à chaque requête**.
   */
  readonly token?: () => string | null;
  readonly fetch?: typeof fetch;
  readonly newKey?: () => string;
  /** Voir `IdentityClientOptions.dataSaver` : l'en-tête est envoyé ou absent, jamais « 0 ». */
  readonly dataSaver?: boolean;
}

export class VerificationClient {
  private readonly f: typeof fetch;
  private readonly newKey: () => string;

  constructor(private readonly options: VerificationClientOptions) {
    // `.bind(globalThis)` : voir `api.ts`. Sans lui, le `fetch` d'un navigateur
    // lève « Illegal invocation », que le `catch` ci-dessous prendrait pour une
    // coupure réseau.
    this.f = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.newKey = options.newKey ?? (() => crypto.randomUUID());
  }

  get language(): Language {
    return this.options.language ?? DEFAULT_LANGUAGE;
  }

  /** Dépose le dossier et ouvre une session chez le prestataire. */
  async deposit(body: verification.DepositRequest): Promise<verification.DepositResponse> {
    const raw = await this.call('POST', verification.PATHS.deposer, body);
    return verification.DepositResponseSchema.parse(raw);
  }

  /** L'état du dossier. Appelé au montage, au retour du réseau, et en boucle courte. */
  async status(): Promise<verification.StatusResponse> {
    const raw = await this.call('GET', verification.PATHS.statut);
    return verification.StatusResponseSchema.parse(raw);
  }

  /**
   * Reprend une tentative interrompue, ou en ouvre une neuve après un refus.
   *
   * **Un seul appel pour les deux gestes**, parce que le serveur en fait un
   * seul : la création de session chez le prestataire est idempotente par
   * personne *(décision D5)*, donc une reprise rend la session inachevée et un
   * nouveau dépôt en crée une. Deux routes auraient obligé l'écran à savoir
   * laquelle appeler — c'est-à-dire à refaire côté client une décision que le
   * serveur prend déjà.
   */
  async retry(): Promise<verification.DepositResponse> {
    const raw = await this.call('POST', verification.PATHS.tentative, {});
    return verification.DepositResponseSchema.parse(raw);
  }

  private async call(method: string, path: string, body?: unknown): Promise<unknown> {
    const headers: Record<string, string> = {
      [HEADERS.language]: this.language,
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    // Lu maintenant, pas à la construction — c'est tout l'objet de ce client.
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
    // L'enveloppe est remontée telle quelle : son `message` est déjà traduit
    // par le serveur, dans la langue que nous venons de lui annoncer.
    if (!response.ok) throw read as ApiError;
    return read;
  }
}
