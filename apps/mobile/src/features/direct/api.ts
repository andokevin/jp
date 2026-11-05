/**
 * V2-4a — le client du direct : le panneau de la boutique et l'écran de
 * l'acheteuse. Même forme que les autres clients (langue, jeton lu à chaque
 * appel, `Offline` distingué d'un refus). La création porte une clé
 * d'idempotence fournie par l'appelant ; les transitions sont des états
 * cibles, sans clé à garder.
 */
import { HEADERS, live, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

export interface OptionsDirect {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
  readonly fetch?: typeof fetch;
}

export class ClientDirect {
  private readonly f: typeof fetch;

  constructor(private readonly options: OptionsDirect) {
    this.f = options.fetch ?? globalThis.fetch.bind(globalThis);
  }

  private async appeler(
    methode: string,
    chemin: string,
    json?: unknown,
    cle?: string,
  ): Promise<unknown> {
    const entetes: Record<string, string> = {
      [HEADERS.language]: this.options.language ?? DEFAULT_LANGUAGE,
    };
    const jeton = this.options.token();
    if (jeton) entetes['Authorization'] = `Bearer ${jeton}`;
    if (cle) entetes[HEADERS.idempotency] = cle;
    if (json !== undefined) entetes['Content-Type'] = 'application/json';
    let reponse: Response;
    try {
      reponse = await this.f(`${this.options.base}${chemin}`, {
        method: methode,
        headers: entetes,
        ...(json !== undefined ? { body: JSON.stringify(json) } : {}),
      });
    } catch {
      throw new Offline('pas de connexion');
    }
    if (reponse.status === 204) return null;
    const lu: unknown = await reponse.json().catch(() => null);
    if (!reponse.ok) {
      const enveloppe = lu !== null && typeof lu === 'object' ? (lu as Partial<ApiError>) : null;
      throw new ApiRequestFailed(reponse.status, enveloppe);
    }
    return lu;
  }

  // ── La boutique ───────────────────────────────────────────────────────

  async mesDirects(): Promise<live.LiveSummaryPage> {
    return live.LiveSummaryPageSchema.parse(await this.appeler('GET', live.PATHS.directs));
  }

  async creer(saisie: live.LiveCreate, cle: string): Promise<live.LiveOwn> {
    return live.LiveOwnSchema.parse(await this.appeler('POST', live.PATHS.directs, saisie, cle));
  }

  async lire(id: string): Promise<live.LiveOwn> {
    return live.LiveOwnSchema.parse(await this.appeler('GET', live.PATHS.direct(id)));
  }

  async demarrer(id: string): Promise<live.LiveOwn> {
    return live.LiveOwnSchema.parse(await this.appeler('POST', live.PATHS.demarrer(id)));
  }

  async pause(id: string): Promise<live.LiveOwn> {
    return live.LiveOwnSchema.parse(await this.appeler('POST', live.PATHS.pause(id)));
  }

  async arreter(id: string): Promise<live.LiveOwn> {
    return live.LiveOwnSchema.parse(await this.appeler('POST', live.PATHS.arreter(id)));
  }

  async fixerArticles(id: string, articleIds: readonly string[]): Promise<live.LiveOwn> {
    return live.LiveOwnSchema.parse(
      await this.appeler('PUT', live.PATHS.articles(id), { articleIds }),
    );
  }

  async aLecran(id: string, articleId: string | null): Promise<live.LiveOwn> {
    return live.LiveOwnSchema.parse(
      await this.appeler('PUT', live.PATHS.aLecran(id), { articleId }),
    );
  }

  async moderer(id: string, messageId: string, hidden: boolean): Promise<void> {
    await this.appeler('PATCH', live.PATHS.moderer(id, messageId), { hidden });
  }

  // ── L'acheteuse ───────────────────────────────────────────────────────

  async enCours(): Promise<live.LiveNowList> {
    return live.LiveNowListSchema.parse(await this.appeler('GET', live.PATHS.enCours));
  }

  async public(id: string): Promise<live.LivePublic> {
    return live.LivePublicSchema.parse(await this.appeler('GET', live.PATHS.public(id)));
  }

  async messages(id: string, apres?: string): Promise<live.LiveMessages> {
    const suite = apres ? `?apres=${encodeURIComponent(apres)}` : '';
    return live.LiveMessagesSchema.parse(
      await this.appeler('GET', `${live.PATHS.messages(id)}${suite}`),
    );
  }

  async ecrire(id: string, text: string): Promise<live.LiveMessage> {
    return live.LiveMessageSchema.parse(
      await this.appeler('POST', live.PATHS.messages(id), { text }),
    );
  }
}
