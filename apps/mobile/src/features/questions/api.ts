/** V2-6 — le client des questions publiques (F1.20) : la fiche et la boutique. */
import { HEADERS, question, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

export class ClientQuestions {
  private readonly f: typeof fetch;

  constructor(
    private readonly options: {
      readonly base: string;
      readonly language: Language;
      readonly token: () => string | null;
      readonly fetch?: typeof fetch;
    },
  ) {
    this.f = options.fetch ?? globalThis.fetch.bind(globalThis);
  }

  private async appeler(methode: string, chemin: string, json?: unknown): Promise<unknown> {
    const entetes: Record<string, string> = {
      [HEADERS.language]: this.options.language ?? DEFAULT_LANGUAGE,
    };
    const jeton = this.options.token();
    if (jeton) entetes['Authorization'] = `Bearer ${jeton}`;
    if (json !== undefined) entetes['Content-Type'] = 'application/json';
    let r: Response;
    try {
      r = await this.f(`${this.options.base}${chemin}`, {
        method: methode,
        headers: entetes,
        ...(json !== undefined ? { body: JSON.stringify(json) } : {}),
      });
    } catch {
      throw new Offline('pas de connexion');
    }
    const lu: unknown = await r.json().catch(() => null);
    if (!r.ok) {
      throw new ApiRequestFailed(
        r.status,
        lu && typeof lu === 'object' ? (lu as Partial<ApiError>) : null,
      );
    }
    return lu;
  }

  async lister(articleId: string, curseur?: string): Promise<question.QuestionPage> {
    const suite = curseur ? `?curseur=${encodeURIComponent(curseur)}` : '';
    return question.QuestionPageSchema.parse(
      await this.appeler('GET', `${question.PATHS.questions(articleId)}${suite}`),
    );
  }

  async poser(articleId: string, text: string): Promise<question.Question> {
    return question.QuestionSchema.parse(
      await this.appeler('POST', question.PATHS.questions(articleId), { text }),
    );
  }

  async boutique(
    filtre: question.QuestionFilter,
    curseur?: string,
  ): Promise<question.QuestionOwnPage> {
    const q = new URLSearchParams({ filtre, ...(curseur ? { curseur } : {}) });
    return question.QuestionOwnPageSchema.parse(
      await this.appeler('GET', `${question.PATHS.boutique}?${q}`),
    );
  }

  async repondre(id: string, text: string): Promise<question.QuestionOwn> {
    return question.QuestionOwnSchema.parse(
      await this.appeler('PUT', question.PATHS.reponse(id), { text }),
    );
  }

  async moderer(id: string, hidden: boolean): Promise<question.QuestionOwn> {
    return question.QuestionOwnSchema.parse(
      await this.appeler('PATCH', question.PATHS.moderer(id), { hidden }),
    );
  }
}
