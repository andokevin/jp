/**
 * V2-3 — le client des abonnements (F7.1, F7.15)
 *
 * Même forme que les autres clients : la langue, le jeton lu à chaque appel,
 * `Offline` distingué d'un refus. Les écritures sont des états cibles :
 * rejouer ne change rien, aucune clé d'idempotence à garder.
 */
import { follow, HEADERS, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

export interface OptionsAbonnements {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
  readonly fetch?: typeof fetch;
}

export class ClientAbonnements {
  private readonly f: typeof fetch;

  constructor(private readonly options: OptionsAbonnements) {
    this.f = options.fetch ?? globalThis.fetch.bind(globalThis);
  }

  private async appeler(methode: string, chemin: string, json?: unknown): Promise<unknown> {
    const entetes: Record<string, string> = {
      [HEADERS.language]: this.options.language ?? DEFAULT_LANGUAGE,
    };
    const jeton = this.options.token();
    if (jeton) entetes['Authorization'] = `Bearer ${jeton}`;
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
    const lu: unknown = await reponse.json().catch(() => null);
    if (!reponse.ok) {
      const enveloppe = lu !== null && typeof lu === 'object' ? (lu as Partial<ApiError>) : null;
      throw new ApiRequestFailed(reponse.status, enveloppe);
    }
    return lu;
  }

  async etat(ref: string): Promise<follow.FollowState> {
    return follow.FollowStateSchema.parse(await this.appeler('GET', follow.PATHS.abonnement(ref)));
  }

  async suivre(ref: string): Promise<follow.FollowState> {
    return follow.FollowStateSchema.parse(await this.appeler('PUT', follow.PATHS.abonnement(ref)));
  }

  async nePlusSuivre(ref: string): Promise<follow.FollowState> {
    return follow.FollowStateSchema.parse(
      await this.appeler('DELETE', follow.PATHS.abonnement(ref)),
    );
  }

  /** R-Q6 — les promotions d'UNE boutique. */
  async regler(ref: string, prefs: follow.FollowPrefs): Promise<follow.FollowState> {
    return follow.FollowStateSchema.parse(
      await this.appeler('PATCH', follow.PATHS.abonnement(ref), prefs),
    );
  }

  async lister(curseur?: string): Promise<follow.FollowedShopPage> {
    const suite = curseur ? `?curseur=${encodeURIComponent(curseur)}` : '';
    return follow.FollowedShopPageSchema.parse(
      await this.appeler('GET', `${follow.PATHS.abonnements}${suite}`),
    );
  }

  /** Côté boutique : ses abonnées (prénom, date). */
  async abonnes(curseur?: string): Promise<follow.Followers> {
    const suite = curseur ? `?curseur=${encodeURIComponent(curseur)}` : '';
    return follow.FollowersSchema.parse(
      await this.appeler('GET', `${follow.PATHS.abonnes}${suite}`),
    );
  }
}
