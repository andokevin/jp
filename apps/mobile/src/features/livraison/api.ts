/**
 * Le client de la livraison : le carnet d'adresses (F3.3, spec D1) et les
 * frais par zone (F3.5, spec D3). Compte requis : le jeton part à chaque
 * appel. POST et PATCH portent la clé d'idempotence que
 * l'appelant fournit (`useEnvoiUnique` : même corps, même clé).
 */
import { address, HEADERS, shipping, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

export interface OptionsLivraison {
  readonly base: string;
  readonly language?: Language;
  readonly token: () => string | null;
  readonly dataSaver?: boolean;
  readonly fetch?: typeof fetch;
}

export class ClientLivraison {
  constructor(private readonly o: OptionsLivraison) {}

  private async appeler(
    methode: string,
    chemin: string,
    options: { readonly corps?: unknown; readonly cle?: string } = {},
  ): Promise<unknown> {
    const f = this.o.fetch ?? globalThis.fetch.bind(globalThis);
    const headers: Record<string, string> = {
      [HEADERS.language]: this.o.language ?? DEFAULT_LANGUAGE,
    };
    const jeton = this.o.token();
    if (jeton) headers['Authorization'] = `Bearer ${jeton}`;
    if (this.o.dataSaver) headers[HEADERS.dataSaver] = '1';
    if (options.cle) headers[HEADERS.idempotency] = options.cle;
    if (options.corps !== undefined) headers['Content-Type'] = 'application/json';
    let r: Response;
    try {
      r = await f(`${this.o.base}${chemin}`, {
        method: methode,
        headers,
        ...(options.corps !== undefined ? { body: JSON.stringify(options.corps) } : {}),
      });
    } catch {
      throw new Offline('pas de connexion');
    }
    // 204 : pas de corps à lire.
    const lu: unknown = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) {
      throw new ApiRequestFailed(
        r.status,
        lu !== null && typeof lu === 'object' ? (lu as Partial<ApiError>) : null,
      );
    }
    return lu;
  }

  async lister(): Promise<address.AddressBook> {
    return address.AddressBookSchema.parse(await this.appeler('GET', address.PATHS.adresses));
  }

  async ajouter(saisie: address.AddressInput, cle: string): Promise<address.Address> {
    return address.AddressSchema.parse(
      await this.appeler('POST', address.PATHS.adresses, { corps: saisie, cle }),
    );
  }

  async modifier(id: string, patch: address.AddressPatch, cle: string): Promise<address.Address> {
    return address.AddressSchema.parse(
      await this.appeler('PATCH', address.PATHS.adresse(id), { corps: patch, cle }),
    );
  }

  async supprimer(id: string): Promise<void> {
    await this.appeler('DELETE', address.PATHS.adresse(id));
  }

  // ── F3.5 — frais par zone ────────────────────────────────────────────────

  async tarifs(): Promise<shipping.DeliveryRates> {
    return shipping.DeliveryRatesSchema.parse(await this.appeler('GET', shipping.PATHS.tarifs));
  }

  async fixerTarifs(
    grille: shipping.DeliveryRatesPut,
    cle: string,
  ): Promise<shipping.DeliveryRates> {
    return shipping.DeliveryRatesSchema.parse(
      await this.appeler('PUT', shipping.PATHS.tarifs, { corps: grille, cle }),
    );
  }

  /** RZ-4 — les frais d'une boutique pour une de mes adresses (F3.2 l'affiche). */
  async frais(shopId: string, addressId: string): Promise<shipping.DeliveryFee> {
    const q = new URLSearchParams({ shopId, addressId });
    return shipping.DeliveryFeeSchema.parse(
      await this.appeler('GET', `${shipping.PATHS.frais}?${q.toString()}`),
    );
  }
}
