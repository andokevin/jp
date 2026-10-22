/** Lot MVP 3 — le client de la boîte. Compte requis : le jeton part à chaque appel. */
import { HEADERS, notification, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

export interface OptionsNotifications {
  readonly base: string;
  readonly language?: Language;
  readonly token: () => string | null;
  readonly fetch?: typeof fetch;
}

export class ClientNotifications {
  constructor(private readonly o: OptionsNotifications) {}

  private async appeler(methode: string, chemin: string, corps?: unknown): Promise<unknown> {
    const f = this.o.fetch ?? globalThis.fetch.bind(globalThis);
    const headers: Record<string, string> = {
      [HEADERS.language]: this.o.language ?? DEFAULT_LANGUAGE,
    };
    const jeton = this.o.token();
    if (jeton) headers['Authorization'] = `Bearer ${jeton}`;
    if (corps !== undefined) headers['Content-Type'] = 'application/json';
    let r: Response;
    try {
      r = await f(`${this.o.base}${chemin}`, {
        method: methode,
        headers,
        ...(corps !== undefined ? { body: JSON.stringify(corps) } : {}),
      });
    } catch {
      throw new Offline('pas de connexion');
    }
    const lu: unknown = await r.json().catch(() => null);
    if (!r.ok) {
      throw new ApiRequestFailed(
        r.status,
        lu !== null && typeof lu === 'object' ? (lu as Partial<ApiError>) : null,
      );
    }
    return lu;
  }

  async lister(): Promise<notification.NotificationList> {
    return notification.NotificationListSchema.parse(
      await this.appeler('GET', notification.PATHS.liste),
    );
  }

  /** F13.3 — le jeton push de cet appareil, pour cette session. */
  async enregistrerAppareil(saisie: notification.PushToken): Promise<void> {
    await this.appeler('PUT', notification.PATHS.appareil, saisie);
  }

  /** Sans identifiants : toutes. Rend le nouveau compte des non lues. */
  async lire(ids?: readonly string[]): Promise<number> {
    const r = (await this.appeler('POST', notification.PATHS.lues, ids ? { ids } : {})) as {
      unread?: unknown;
    };
    return typeof r.unread === 'number' ? r.unread : 0;
  }
}
