/** V2-11 — le client de la fidélité : mes clientes, mes paliers (boutique) ; mon palier (acheteuse). */
import { HEADERS, loyalty, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

export class ClientFidelite {
  constructor(
    private readonly options: {
      readonly base: string;
      readonly language: Language;
      readonly token: () => string | null;
      readonly fetch?: typeof fetch;
    },
  ) {}

  private async appeler(
    methode: string,
    chemin: string,
    json?: unknown,
    plus: Record<string, string> = {},
  ): Promise<unknown> {
    const f = this.options.fetch ?? globalThis.fetch.bind(globalThis);
    const entetes: Record<string, string> = {
      [HEADERS.language]: this.options.language ?? DEFAULT_LANGUAGE,
    };
    const jeton = this.options.token();
    if (jeton) entetes['Authorization'] = `Bearer ${jeton}`;
    if (json !== undefined) entetes['Content-Type'] = 'application/json';
    Object.assign(entetes, plus);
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

  async clientes(q: Partial<loyalty.CustomerListQuery> = {}): Promise<loyalty.CustomerList> {
    const p = new URLSearchParams();
    if (q.tri) p.set('tri', q.tri);
    if (q.palier) p.set('palier', q.palier);
    if (q.inactivesJours) p.set('inactivesJours', String(q.inactivesJours));
    if (q.curseur) p.set('curseur', q.curseur);
    const qs = p.toString();
    return loyalty.CustomerListSchema.parse(
      await this.appeler('GET', `${loyalty.PATHS.clientes}${qs ? `?${qs}` : ''}`),
    );
  }

  async fiche(id: string): Promise<loyalty.CustomerDetail> {
    return loyalty.CustomerDetailSchema.parse(await this.appeler('GET', loyalty.PATHS.cliente(id)));
  }

  async fixerNote(id: string, text: string | null): Promise<string | null> {
    const r = (await this.appeler('PUT', loyalty.PATHS.note(id), { text })) as {
      note: string | null;
    };
    return r.note;
  }

  /** F7.9 — la clé d'idempotence est donnée par l'appelant : deux appuis, un code. */
  async envoyerCode(id: string, s: loyalty.CodeSend, cle: string): Promise<loyalty.PersonalCode> {
    return loyalty.PersonalCodeSchema.parse(
      await this.appeler('POST', loyalty.PATHS.codes(id), s, { [HEADERS.idempotency]: cle }),
    );
  }

  async paliers(): Promise<loyalty.Tiers> {
    return loyalty.TiersSchema.parse(await this.appeler('GET', loyalty.PATHS.paliers));
  }

  async fixerPaliers(s: loyalty.TiersSet): Promise<loyalty.Tiers> {
    return loyalty.TiersSchema.parse(await this.appeler('PUT', loyalty.PATHS.paliers, s));
  }

  async monPalier(ref: string): Promise<loyalty.MyTier> {
    return loyalty.MyTierSchema.parse(await this.appeler('GET', loyalty.PATHS.monPalier(ref)));
  }
}
