/**
 * Le client d'identité — F0.1
 *
 * Réduit aux deux appels du parcours d'authentification, et **partagé par les
 * deux clients** : il n'utilise que `fetch`, que React Native fournit comme le
 * navigateur. Il a vécu dans `apps/web` le temps d'un sprint ; l'écran natif
 * aurait dû en écrire un jumeau, avec les mêmes trois pièges à retrouver.
 *
 * Trois choses qu'il fait, et qu'aucun écran ne refait :
 *
 *   1. **poser `Idempotency-Key`** sur chaque écriture *(RB10)* ;
 *   2. **annoncer la langue** — le serveur traduit lui-même ses messages, donc
 *      un `Accept-Language: mg` suffit à faire revenir les erreurs en
 *      malgache. Retraduire ici dupliquerait les catalogues ;
 *   3. **distinguer le hors ligne d'une panne serveur** : `fetch` ne rejette
 *      que sur un problème réseau ; une 500 est une réponse. Les deux ne se
 *      racontent pas pareil, et sur un réseau malgache la différence est
 *      quotidienne.
 *
 * `fetch` et le générateur de clés sont injectables — c'est ce qui rend les
 * tests déterministes sans simulacre de module.
 */
import { auth, HEADERS, legal, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';

/** Levée quand la requête n'est jamais partie. À ne pas confondre avec une erreur du serveur. */
export class Offline extends Error {
  override readonly name = 'Offline';
}

export interface IdentityClientOptions {
  readonly base: string;
  readonly language?: Language;
  readonly fetch?: typeof fetch;
  /** Injectable pour rendre les tests déterministes. */
  readonly newKey?: () => string;
  /**
   * When true, sends `X-Data-Saver: 1` on every request so the server can
   * trim optional payload fields. The signal is opt-in : callers that
   * don't pass this option get the full response, unchanged.
   *
   * Wired from `magasin.lire(CLES.economieDonnees)` on mobile ; the web
   * client leaves it unset for now (there is no OS-level data-saving mode
   * to inherit from).
   */
  readonly dataSaver?: boolean;
  /**
   * Le nom que l'appareil se donne — en-tête `X-Device-Label` *(RG-6)*.
   *
   * **Il ne sert qu'une fois, et c'est ici qu'il faut le poser** : le serveur
   * l'écrit sur la ligne `session` au moment où la session s'OUVRE, et ne le
   * relit jamais ensuite. Un libellé envoyé par le client général, sur les
   * requêtes suivantes, arrive trop tard et ne corrige rien.
   *
   * Sans lui, le serveur se rabat sur un dérivé du `User-Agent` : la liste des
   * appareils affiche alors « Mozilla/5.0 », qui ne distingue rien de rien.
   */
  readonly deviceLabel?: string;
}

export class IdentityClient {
  private readonly f: typeof fetch;
  private readonly newKey: () => string;

  constructor(private readonly options: IdentityClientOptions) {
    // `.bind(globalThis)` n'est pas décoratif : dans un navigateur, `fetch`
    // appelé avec un autre `this` que la fenêtre lève « Illegal invocation ».
    // Rangé tel quel dans un champ puis appelé en `this.f(…)`, il échouerait à
    // chaque requête — et comme l'échec est un `TypeError`, il ressemblerait
    // trait pour trait à une coupure réseau. On afficherait « pas de
    // connexion » à quelqu'un de parfaitement connecté.
    this.f = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.newKey = options.newKey ?? (() => crypto.randomUUID());
  }

  /** La langue courante, telle qu'elle part dans `Accept-Language`. */
  get language(): Language {
    return this.options.language ?? DEFAULT_LANGUAGE;
  }

  /**
   * Étape 1 — demande d'un code à six chiffres.
   *
   * **La réponse est la même que le compte existe ou non** *(R-C9)* : l'écran
   * ne doit donc jamais chercher à y lire l'existence d'un compte.
   *
   * `purpose` distingue les trois usages du même code. `reverify` est celui de
   * F0.2 *(D10)* : prouver son identité pour couper un appareil. Il ne pouvait
   * pas réutiliser `login` — le débit et l'audit auraient mélangé « je me
   * connecte » et « je prouve qui je suis », or c'est la seconde question
   * qu'on pose en premier après une coupure contestée.
   */
  async requestCode(
    email: string,
    purpose?: 'signup' | 'login' | 'reverify',
  ): Promise<auth.OtpResponse> {
    const brut = await this.post('/identite/otp/emettre', {
      email,
      ...(purpose ? { purpose } : {}),
    });
    return auth.OtpResponseSchema.parse(brut);
  }

  /**
   * Étape 2 — vérification du code, qui ouvre la session et crée le compte si
   * l'adresse est inconnue. `firstName` n'est envoyé qu'à l'inscription.
   *
   * ⚠️ **Les clés sont celles du CONTRAT, pas celles de la conversation.**
   * Ces dix lignes envoyaient `prenom` et `langue` là où `verifyOtpSchema`
   * attend `firstName` et `language` : Zod ignorait les deux champs inconnus,
   * `firstName` restait `undefined`, et **le prénom était silencieusement
   * perdu** — l'écran suivant le redemandait à chaque connexion. Le hook, lui,
   * passait déjà `firstName` à une signature qui lisait `prenom` : la faute
   * était des deux côtés, donc invisible aux deux.
   */
  async verifyCode(params: {
    readonly email: string;
    readonly code: string;
    readonly firstName?: string;
    /** F0.10 (RI-4) — la session invitée que ce compte reprend. */
    readonly guestToken?: string;
  }): Promise<auth.SessionResponse> {
    const body: Record<string, unknown> = {
      email: params.email,
      code: params.code,
      language: this.language,
      // F13.7 (RC-1) — les conditions présentées sous « Recevoir le code ».
      termsVersion: legal.LEGAL_VERSION,
    };
    if (params.firstName !== undefined) body['firstName'] = params.firstName;
    if (params.guestToken !== undefined) body['guestToken'] = params.guestToken;

    const brut = await this.post('/identite/otp/verifier', body);
    return auth.SessionResponseSchema.parse(brut);
  }

  /**
   * F0.2 — la rotation du jeton de rafraîchissement.
   *
   * **Aucun en-tête `Authorization`** *(règle T-2)* : cette route
   * s'authentifie elle-même, par le secret qui voyage dans le CORPS. Dans le
   * cas nominal le jeton d'accès vient justement d'expirer — c'est le motif
   * de l'appel. Et un en-tête finit dans les journaux d'accès des mandataires ;
   * pas le corps.
   *
   * Elle ne passe pas par `ClientApi` : celui-ci rejoue sur 401 en appelant
   * une rotation, et faire tourner la rotation par ce chemin-là la ferait
   * s'appeler elle-même.
   */
  async refresh(jetonRafraichissement: string): Promise<auth.RefreshResponse> {
    const brut = await this.post('/identite/rafraichir', { jetonRafraichissement });
    return auth.RefreshResponseSchema.parse(brut);
  }

  /**
   * Le prénom, posé APRÈS l'ouverture de session.
   *
   * ⚠️ **C'est la seule façon correcte de finir l'inscription**, et le parcours
   * ne le faisait pas : il rappelait `verifyCode` avec le même code à usage
   * unique, que le serveur venait de consommer. Résultat, toute création de
   * compte se terminait sur « Ce code a expiré. Demandez-en un nouveau. » — un
   * message faux, sur un écran où l'on n'avait rien fait de mal, et le compte
   * restait sans prénom.
   *
   * Un code à usage unique est à usage unique : il ouvre la session, et tout ce
   * qui suit se fait avec le JETON. D'où le `Bearer` ici, et la route de profil
   * plutôt que celle de vérification.
   */
  async updateProfile(
    token: string,
    champs: { readonly firstName: string },
  ): Promise<auth.ProfileResponse> {
    const brut = await this.envoyer('PATCH', '/identite/profil', champs, token);
    return auth.ProfileResponseSchema.parse(brut);
  }

  private post(path: string, body: unknown): Promise<unknown> {
    return this.envoyer('POST', path, body);
  }

  private async envoyer(
    methode: string,
    path: string,
    body: unknown,
    token?: string,
  ): Promise<unknown> {
    // Les en-têtes sont construits HORS du `try` : seul `fetch` y reste, car
    // seule son erreur est une coupure. Une erreur ici (un `crypto` absent)
    // est un défaut, pas « pas de connexion ».
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      [HEADERS.language]: this.language,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(this.options.deviceLabel ? { [HEADERS.deviceLabel]: this.options.deviceLabel } : {}),
      // La clé est posée ICI et nulle part ailleurs : un écran qui
      // l'oublierait ouvrirait un trou dans RB10, invisible jusqu'au jour
      // où un renvoi de code compterait double.
      [HEADERS.idempotency]: this.newKey(),
      // The data-saver header is CONDITIONAL. Sending `X-Data-Saver: 0`
      // when disabled would be a lie — the standard reads the mere
      // presence of the header as opt-in, so absence IS the opt-out.
      ...(this.options.dataSaver ? { [HEADERS.dataSaver]: '1' } : {}),
    };
    const corps = JSON.stringify(body);
    let response: Response;
    try {
      response = await this.f(`${this.options.base}${path}`, {
        method: methode,
        headers,
        body: corps,
      });
    } catch {
      throw new Offline('pas de connexion');
    }

    const lu: unknown = await response.json().catch(() => null);
    // L'enveloppe est remontée telle quelle : son `message` est déjà traduit
    // par le serveur, dans la langue que nous venons de lui annoncer.
    if (!response.ok) {
      // F0.14 (RD-3, RD-6) — `Retry-After` alimente le décompte du client.
      // Lu ici, où l'on a la réponse ; l'écran ne voit que l'erreur.
      // Seulement sur un 429 : un 503 de mandataire porte parfois l'en-tête,
      // et il ne faut pas l'afficher comme « trop de demandes ».
      const brut = response.status === 429 ? Number(response.headers?.get?.('retry-after')) : NaN;
      const retryAfterS = Number.isFinite(brut) && brut > 0 ? Math.ceil(brut) : undefined;
      throw { ...(lu as ApiError), ...(retryAfterS !== undefined ? { retryAfterS } : {}) };
    }
    return lu;
  }
}
