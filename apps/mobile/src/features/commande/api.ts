/**
 * F3.7 — le client de la commande. Compte requis : le jeton part à chaque
 * appel. `creer` porte la clé d'idempotence que l'appelant fournit
 * (`useEnvoiUnique` : même boutique et même adresse, même clé).
 */
import { HEADERS, order, payment, type ApiError } from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

export interface OptionsCommande {
  readonly base: string;
  readonly language?: Language;
  readonly token: () => string | null;
  readonly dataSaver?: boolean;
  readonly fetch?: typeof fetch;
}

export class ClientCommande {
  constructor(private readonly o: OptionsCommande) {}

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
    const lu: unknown = await r.json().catch(() => null);
    if (!r.ok) {
      throw new ApiRequestFailed(
        r.status,
        lu !== null && typeof lu === 'object' ? (lu as Partial<ApiError>) : null,
      );
    }
    return lu;
  }

  /** `POST /commandes` — 201 créée, 200 la même commande en attente. */
  async creer(saisie: order.OrderCreate, cle: string): Promise<order.Order> {
    return order.OrderSchema.parse(
      await this.appeler('POST', order.PATHS.commandes, { corps: saisie, cle }),
    );
  }

  async lire(id: string): Promise<order.Order> {
    return order.OrderSchema.parse(await this.appeler('GET', order.PATHS.commande(id)));
  }

  async lister(): Promise<order.OrderList> {
    return order.OrderListSchema.parse(await this.appeler('GET', order.PATHS.commandes));
  }

  /** F3.8 — `POST /commandes/:id/annuler` : la commande annulée (ou remboursée). */
  async annuler(id: string, saisie: order.OrderCancel, cle: string): Promise<order.Order> {
    return order.OrderSchema.parse(
      await this.appeler('POST', order.PATHS.annuler(id), { corps: saisie, cle }),
    );
  }

  /** F5.1 — le bordereau de préparation (boutique seulement). */
  async bordereau(id: string): Promise<order.PackingSlip> {
    return order.PackingSlipSchema.parse(await this.appeler('GET', order.PATHS.bordereau(id)));
  }

  /** F5.11 — le fil de remise, vu par qui le lit (acheteuse ou boutique). */
  async remise(id: string): Promise<order.HandoverThread> {
    return order.HandoverThreadSchema.parse(await this.appeler('GET', order.PATHS.remise(id)));
  }

  async ecrireRemise(
    id: string,
    saisie: order.HandoverMessageCreate,
    cle: string,
  ): Promise<order.HandoverThread> {
    return order.HandoverThreadSchema.parse(
      await this.appeler('POST', order.PATHS.remiseMessages(id), { corps: saisie, cle }),
    );
  }

  /** F5.11 — une proposition remplace la précédente, tant que rien n'est convenu. */
  async proposerRemise(
    id: string,
    saisie: order.HandoverPointPropose,
    cle: string,
  ): Promise<order.HandoverThread> {
    return order.HandoverThreadSchema.parse(
      await this.appeler('PUT', order.PATHS.remisePoint(id), { corps: saisie, cle }),
    );
  }

  /** F5.11 — accepter la proposition lue (`proposedAt`), pas une plus récente. */
  async accepterRemise(
    id: string,
    saisie: order.HandoverAgree,
    cle: string,
  ): Promise<order.HandoverThread> {
    return order.HandoverThreadSchema.parse(
      await this.appeler('POST', order.PATHS.remiseAccord(id), { corps: saisie, cle }),
    );
  }

  /** F5.2 — la boutique déclare l'étape suivante (et le moyen à l'expédition). */
  async avancer(id: string, saisie: order.ShopOrderAdvance, cle: string): Promise<order.Order> {
    return order.OrderSchema.parse(
      await this.appeler('POST', order.PATHS.boutiqueStatut(id), { corps: saisie, cle }),
    );
  }

  /** F5.2 — l'acheteuse a reçu son colis. */
  async recue(id: string, cle: string): Promise<order.Order> {
    return order.OrderSchema.parse(await this.appeler('POST', order.PATHS.recue(id), { cle }));
  }

  /** F3.9 — les commandes payées de MA boutique, et ses annulations des 30 jours. */
  async listerBoutique(): Promise<order.ShopOrderList> {
    return order.ShopOrderListSchema.parse(await this.appeler('GET', order.PATHS.boutique));
  }

  async lireBoutique(id: string): Promise<order.Order> {
    return order.OrderSchema.parse(await this.appeler('GET', order.PATHS.boutiqueCommande(id)));
  }

  /** F3.9 — la boutique annule : motif obligatoire, texte pour « Autre ». */
  async annulerBoutique(
    id: string,
    saisie: order.ShopOrderCancel,
    cle: string,
  ): Promise<order.Order> {
    return order.OrderSchema.parse(
      await this.appeler('POST', order.PATHS.boutiqueAnnuler(id), { corps: saisie, cle }),
    );
  }

  /**
   * F4.1 — `POST /commandes/:id/paiement` : le lien Papi à ouvrir. Une
   * tentative vivante est rendue telle quelle (un seul lien).
   */
  async payer(id: string, cle: string, choix?: payment.PaymentStart): Promise<payment.PaymentView> {
    return payment.PaymentViewSchema.parse(
      await this.appeler('POST', payment.PATHS.paiement(id), {
        cle,
        ...(choix ? { corps: choix } : {}),
      }),
    );
  }

  /** Lot P — les moyens que le serveur propose (Papi, MVola par C4M). */
  async moyens(): Promise<payment.PaymentOptions> {
    return payment.PaymentOptionsSchema.parse(await this.appeler('GET', payment.PATHS.moyens));
  }

  /** F4.1 — où en est le paiement (relu chez Papi par le serveur) ; `null` : jamais tenté. */
  async paiement(id: string): Promise<payment.PaymentView | null> {
    try {
      return payment.PaymentViewSchema.parse(await this.appeler('GET', payment.PATHS.paiement(id)));
    } catch (e) {
      if (e instanceof ApiRequestFailed && e.status === 404) return null;
      throw e;
    }
  }
}
