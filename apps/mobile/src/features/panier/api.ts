/**
 * F3.1 — le client du panier. Compte requis : le jeton part à chaque appel.
 * Retirer une ligne, c'est annuler sa réservation (`DELETE /reservations/:id`).
 */
import { cart, HEADERS, reservation, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

export interface OptionsPanier {
  readonly base: string;
  readonly language?: Language;
  readonly token: () => string | null;
  readonly dataSaver?: boolean;
  readonly fetch?: typeof fetch;
}

export class ClientPanier {
  constructor(private readonly o: OptionsPanier) {}

  private async appeler(methode: string, chemin: string): Promise<unknown> {
    const f = this.o.fetch ?? globalThis.fetch.bind(globalThis);
    const headers: Record<string, string> = {
      [HEADERS.language]: this.o.language ?? DEFAULT_LANGUAGE,
    };
    const jeton = this.o.token();
    if (jeton) headers['Authorization'] = `Bearer ${jeton}`;
    if (this.o.dataSaver) headers[HEADERS.dataSaver] = '1';
    let r: Response;
    try {
      r = await f(`${this.o.base}${chemin}`, { method: methode, headers });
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

  /** `GET /panier` ; `adresse` : celle des frais (F3.2), sinon les frais restent à choisir. */
  async lire(adresse: string | null): Promise<cart.Cart> {
    const q = adresse ? `?${new URLSearchParams({ adresse }).toString()}` : '';
    return cart.CartSchema.parse(await this.appeler('GET', `${cart.PATHS.panier}${q}`));
  }

  /** Retirer = annuler la réservation (F1.10). */
  async retirer(reservationId: string): Promise<void> {
    await this.appeler('DELETE', reservation.PATHS.reservation(reservationId));
  }
}
