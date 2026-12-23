/** V2-10 — le client des promotions boutique (F7.22). */
import { HEADERS, promotion, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

export class ClientPromotions {
  constructor(
    private readonly options: {
      readonly base: string;
      readonly language: Language;
      readonly token: () => string | null;
      readonly fetch?: typeof fetch;
      readonly nouvelleCle?: () => string;
    },
  ) {}

  private async appeler(
    methode: string,
    chemin: string,
    json?: unknown,
    cle?: string,
  ): Promise<unknown> {
    const f = this.options.fetch ?? globalThis.fetch.bind(globalThis);
    const entetes: Record<string, string> = {
      [HEADERS.language]: this.options.language ?? DEFAULT_LANGUAGE,
    };
    const jeton = this.options.token();
    if (jeton) entetes['Authorization'] = `Bearer ${jeton}`;
    if (json !== undefined) entetes['Content-Type'] = 'application/json';
    if (cle) entetes[HEADERS.idempotency] = cle;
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

  async lister(): Promise<promotion.PromotionList> {
    return promotion.PromotionListSchema.parse(
      await this.appeler('GET', promotion.PATHS.promotions),
    );
  }

  async apercu(saisie: promotion.PromotionCreateInput): Promise<promotion.PromotionPreview> {
    return promotion.PromotionPreviewSchema.parse(
      await this.appeler('POST', promotion.PATHS.apercu, saisie),
    );
  }

  /** La clé d'idempotence est donnée par l'appelant : un second appui ne crée rien de plus. */
  async lancer(saisie: promotion.PromotionCreateInput, cle: string): Promise<promotion.Promotion> {
    return promotion.PromotionSchema.parse(
      await this.appeler('POST', promotion.PATHS.promotions, saisie, cle),
    );
  }

  async arreter(id: string): Promise<promotion.Promotion> {
    return promotion.PromotionSchema.parse(await this.appeler('POST', promotion.PATHS.arret(id)));
  }
}
