/**
 * F6.3 / F6.4 — le client du signalement. Compte requis. Chaque écriture
 * porte la clé que l'appelant fournit (`useEnvoiUnique`) ; une photo part en
 * corps binaire, avant son message.
 */
import { dispute, HEADERS, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

export interface OptionsLitige {
  readonly base: string;
  readonly language?: Language;
  readonly token: () => string | null;
  readonly fetch?: typeof fetch;
}

type Corps = { readonly json: unknown } | { readonly binaire: Blob; readonly type: string };

export class ClientLitige {
  constructor(private readonly o: OptionsLitige) {}

  private async appeler(
    methode: string,
    chemin: string,
    options: { readonly corps?: Corps; readonly cle?: string } = {},
  ): Promise<unknown> {
    const f = this.o.fetch ?? globalThis.fetch.bind(globalThis);
    const headers: Record<string, string> = {
      [HEADERS.language]: this.o.language ?? DEFAULT_LANGUAGE,
    };
    const jeton = this.o.token();
    if (jeton) headers['Authorization'] = `Bearer ${jeton}`;
    if (options.cle) headers[HEADERS.idempotency] = options.cle;
    let body: string | Blob | undefined;
    if (options.corps && 'json' in options.corps) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.corps.json);
    } else if (options.corps) {
      headers['Content-Type'] = options.corps.type;
      body = options.corps.binaire;
    }
    let r: Response;
    try {
      r = await f(`${this.o.base}${chemin}`, {
        method: methode,
        headers,
        ...(body ? { body } : {}),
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

  /** Le dernier dossier de la commande ; `null` : aucun. */
  async lire(orderId: string): Promise<dispute.Dispute | null> {
    try {
      return dispute.DisputeSchema.parse(await this.appeler('GET', dispute.PATHS.ouvrir(orderId)));
    } catch (e) {
      if (e instanceof ApiRequestFailed && e.status === 404) return null;
      throw e;
    }
  }

  async ouvrir(orderId: string, saisie: dispute.DisputeOpen, cle: string) {
    return dispute.DisputeSchema.parse(
      await this.appeler('POST', dispute.PATHS.ouvrir(orderId), { corps: { json: saisie }, cle }),
    );
  }

  async ecrire(id: string, saisie: dispute.DisputeMessageCreate, cle: string) {
    return dispute.DisputeSchema.parse(
      await this.appeler('POST', dispute.PATHS.messages(id), { corps: { json: saisie }, cle }),
    );
  }

  async resoudre(id: string, cle: string) {
    return dispute.DisputeSchema.parse(
      await this.appeler('POST', dispute.PATHS.resoudre(id), { cle }),
    );
  }

  /** F6.1 — l'avis sur une commande reçue. */
  async noter(orderId: string, saisie: dispute.ReviewCreate, cle: string) {
    return dispute.MyReviewSchema.parse(
      await this.appeler('POST', dispute.PATHS.avis(orderId), { corps: { json: saisie }, cle }),
    );
  }

  /** F6.4 — une photo (JPEG préparé sur le téléphone), avant son message. */
  async envoyerPhoto(octets: Blob, type: string, cle: string): Promise<dispute.DisputePhoto> {
    return dispute.DisputePhotoSchema.parse(
      await this.appeler('POST', dispute.PATHS.photos, { corps: { binaire: octets, type }, cle }),
    );
  }
}
