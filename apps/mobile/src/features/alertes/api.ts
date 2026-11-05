/** V2-7 — le client des alertes « Prévenez-moi quand ça revient » (F7.4). */
import { HEADERS, restock, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

export class ClientAlertes {
  constructor(
    private readonly options: {
      readonly base: string;
      readonly language: Language;
      readonly token: () => string | null;
      readonly fetch?: typeof fetch;
    },
  ) {}

  private async appeler(methode: string, chemin: string): Promise<unknown> {
    const f = this.options.fetch ?? globalThis.fetch.bind(globalThis);
    const entetes: Record<string, string> = {
      [HEADERS.language]: this.options.language ?? DEFAULT_LANGUAGE,
    };
    const jeton = this.options.token();
    if (jeton) entetes['Authorization'] = `Bearer ${jeton}`;
    let r: Response;
    try {
      r = await f(`${this.options.base}${chemin}`, { method: methode, headers: entetes });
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

  async etat(variantId: string): Promise<restock.RestockAlertState> {
    return restock.RestockAlertStateSchema.parse(
      await this.appeler('GET', restock.PATHS.alerte(variantId)),
    );
  }

  async demander(variantId: string): Promise<restock.RestockAlertState> {
    return restock.RestockAlertStateSchema.parse(
      await this.appeler('PUT', restock.PATHS.alerte(variantId)),
    );
  }

  async annuler(variantId: string): Promise<restock.RestockAlertState> {
    return restock.RestockAlertStateSchema.parse(
      await this.appeler('DELETE', restock.PATHS.alerte(variantId)),
    );
  }

  async lister(): Promise<restock.RestockAlertList> {
    return restock.RestockAlertListSchema.parse(
      await this.appeler('GET', restock.PATHS.mesAlertes),
    );
  }
}
