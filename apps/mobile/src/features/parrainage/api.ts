/** V2-9 — le client du parrainage (F7.12) : mon résumé, « J'ai un code ». */
import { HEADERS, referral, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

export class ClientParrainage {
  constructor(
    private readonly options: {
      readonly base: string;
      readonly language: Language;
      readonly token: () => string | null;
      readonly fetch?: typeof fetch;
    },
  ) {}

  private async appeler(methode: string, chemin: string, json?: unknown): Promise<unknown> {
    const f = this.options.fetch ?? globalThis.fetch.bind(globalThis);
    const entetes: Record<string, string> = {
      [HEADERS.language]: this.options.language ?? DEFAULT_LANGUAGE,
    };
    const jeton = this.options.token();
    if (jeton) entetes['Authorization'] = `Bearer ${jeton}`;
    if (json !== undefined) entetes['Content-Type'] = 'application/json';
    let r: Response;
    try {
      r = await f(`${this.options.base}${chemin}`, {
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

  async lire(): Promise<referral.ReferralSummary> {
    return referral.ReferralSummarySchema.parse(
      await this.appeler('GET', referral.PATHS.parrainage),
    );
  }

  async rejoindre(code: string): Promise<referral.ReferralSummary> {
    return referral.ReferralSummarySchema.parse(
      await this.appeler('POST', referral.PATHS.filleul, { code }),
    );
  }
}
