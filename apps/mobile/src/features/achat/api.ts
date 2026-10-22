/**
 * F1.10 — le client de la réservation (spec D1). Compte **ou** invitée :
 * le jeton de compte s'il y en a un, sinon la session invitée (F0.10).
 */
import { HEADERS, reservation, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

export interface OptionsReservation {
  readonly base: string;
  readonly language?: Language;
  readonly token: () => string | null;
  readonly guestToken?: () => string | null;
  readonly fetch?: typeof fetch;
  readonly newKey?: () => string;
}

export class ClientReservation {
  constructor(private readonly o: OptionsReservation) {}

  private async appeler(methode: string, chemin: string, corps?: unknown): Promise<unknown> {
    const f = this.o.fetch ?? globalThis.fetch.bind(globalThis);
    const headers: Record<string, string> = {
      [HEADERS.language]: this.o.language ?? DEFAULT_LANGUAGE,
    };
    const jeton = this.o.token();
    const invite = jeton ? null : (this.o.guestToken?.() ?? null);
    if (jeton) headers['Authorization'] = `Bearer ${jeton}`;
    else if (invite) headers[HEADERS.guestSession] = invite;
    if (methode === 'POST') {
      headers[HEADERS.idempotency] = (this.o.newKey ?? (() => crypto.randomUUID()))();
    }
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

  async reserver(saisie: reservation.ReservationCreate): Promise<reservation.Reservation> {
    return reservation.ReservationSchema.parse(
      await this.appeler('POST', reservation.PATHS.reservations, saisie),
    );
  }

  async lire(id: string): Promise<reservation.Reservation> {
    return reservation.ReservationSchema.parse(
      await this.appeler('GET', reservation.PATHS.reservation(id)),
    );
  }

  async annuler(id: string): Promise<reservation.Reservation> {
    return reservation.ReservationSchema.parse(
      await this.appeler('DELETE', reservation.PATHS.reservation(id)),
    );
  }
}
