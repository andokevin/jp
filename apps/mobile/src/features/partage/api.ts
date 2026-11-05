/** V2-8 — le client du partage (F7.11) : un lien court et son aperçu. */
import { HEADERS, share, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

export class ClientPartage {
  constructor(
    private readonly options: {
      readonly base: string;
      readonly language: Language;
      readonly token: () => string | null;
      readonly fetch?: typeof fetch;
    },
  ) {}

  async creer(saisie: share.ShareCreate): Promise<share.ShareLink> {
    const f = this.options.fetch ?? globalThis.fetch.bind(globalThis);
    const entetes: Record<string, string> = {
      [HEADERS.language]: this.options.language ?? DEFAULT_LANGUAGE,
      'Content-Type': 'application/json',
    };
    const jeton = this.options.token();
    if (jeton) entetes['Authorization'] = `Bearer ${jeton}`;
    let r: Response;
    try {
      r = await f(`${this.options.base}${share.PATHS.partages}`, {
        method: 'POST',
        headers: entetes,
        body: JSON.stringify(saisie),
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
    return share.ShareLinkSchema.parse(lu);
  }
}
