/**
 * Le client du catalogue côté boutique — F1.1, F1.2, F1.6, F1.7
 *
 * Même forme que les clients de `@jp/identite` (langue, jeton lu à chaque
 * appel, `Offline` distingué d'un refus), avec deux différences :
 *
 * - la clé d'idempotence est **fournie par l'appelant** : un envoi rejoué
 *   après une coupure garde la sienne (RB10, `useEnvoiUnique`) ;
 * - une photo part en **corps binaire**, pas en JSON.
 */
import {
  article,
  category,
  dashboard,
  HEADERS,
  payment,
  shipping,
  stock,
  storefront,
  type ApiError,
  type Page,
} from '@jp/contracts';
import { DEFAULT_LANGUAGE, type Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

export interface OptionsCatalogue {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
  readonly fetch?: typeof fetch;
  readonly nouvelleCle?: () => string;
}

type Corps = { readonly json: unknown } | { readonly binaire: Blob; readonly type: string };

export class ClientCatalogue {
  private readonly f: typeof fetch;
  private readonly nouvelleCle: () => string;

  constructor(private readonly options: OptionsCatalogue) {
    this.f = options.fetch ?? globalThis.fetch.bind(globalThis);
    this.nouvelleCle = options.nouvelleCle ?? (() => crypto.randomUUID());
  }

  /** Un appel : la clé est celle donnée, ou une neuve pour toute écriture. */
  private async appeler(
    methode: string,
    chemin: string,
    corps?: Corps,
    cle?: string,
  ): Promise<unknown> {
    const entetes: Record<string, string> = {
      [HEADERS.language]: this.options.language ?? DEFAULT_LANGUAGE,
    };
    const jeton = this.options.token();
    if (jeton) entetes['Authorization'] = `Bearer ${jeton}`;
    if (methode !== 'GET') entetes[HEADERS.idempotency] = cle ?? this.nouvelleCle();
    let body: string | Blob | undefined;
    if (corps && 'json' in corps) {
      entetes['Content-Type'] = 'application/json';
      body = JSON.stringify(corps.json);
    } else if (corps) {
      entetes['Content-Type'] = corps.type;
      body = corps.binaire;
    }
    let reponse: Response;
    try {
      reponse = await this.f(`${this.options.base}${chemin}`, {
        method: methode,
        headers: entetes,
        ...(body !== undefined ? { body } : {}),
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

  /** La boutique du compte, ou `null` (404 : pas encore ouverte). */
  async boutique(): Promise<article.ShopOwn | null> {
    try {
      return article.ShopOwnSchema.parse(await this.appeler('GET', article.PATHS.boutique));
    } catch (e) {
      if (e instanceof ApiRequestFailed && e.status === 404) return null;
      throw e;
    }
  }

  async ouvrirBoutique(nom: string, cle?: string): Promise<article.ShopOwn> {
    return article.ShopOwnSchema.parse(
      await this.appeler('POST', article.PATHS.boutique, { json: { name: nom } }, cle),
    );
  }

  /** F1.19 (RC-4) — le chiffre des 30 derniers jours par origine. */
  async tableauDeBord(): Promise<dashboard.TableauDeBord> {
    return dashboard.TableauDeBordSchema.parse(
      await this.appeler('GET', dashboard.PATHS.tableauDeBord),
    );
  }

  /** Lot MVP 6 — ce que JP doit à la boutique, et ses mouvements. */
  async argent(): Promise<payment.ShopMoney> {
    return payment.ShopMoneySchema.parse(await this.appeler('GET', payment.PATHS.argent));
  }

  /** F1.11 (D3) — « À propos » ; une chaîne vide efface. Rend la boutique. */
  async fixerPresentation(description: string, cle?: string): Promise<article.ShopOwn> {
    return article.ShopOwnSchema.parse(
      await this.appeler('PATCH', storefront.PATHS.description, { json: { description } }, cle),
    );
  }

  /** F5.9 (RD-2) — le délai d'expédition annoncé ; `null` le retire. Rend la boutique. */
  async fixerDelai(days: number | null, cle?: string): Promise<article.ShopOwn> {
    return article.ShopOwnSchema.parse(
      await this.appeler('PUT', shipping.PATHS.delaiDeclare, { json: { days } }, cle),
    );
  }

  /** D2 — une photo, sous la clé de son premier essai. */
  async televerserPhoto(octets: Blob, type: string, cle: string): Promise<article.PhotoUploaded> {
    return article.PhotoUploadedSchema.parse(
      await this.appeler('POST', article.PATHS.photos, { binaire: octets, type }, cle),
    );
  }

  async creer(saisie: article.ArticleCreate, cle?: string): Promise<article.ArticleOwn> {
    return article.ArticleOwnSchema.parse(
      await this.appeler('POST', article.PATHS.articles, { json: saisie }, cle),
    );
  }

  async creerExpress(saisie: article.ArticleExpress, cle?: string): Promise<article.ArticleOwn> {
    return article.ArticleOwnSchema.parse(
      await this.appeler('POST', article.PATHS.express, { json: saisie }, cle),
    );
  }

  async lister(curseur?: string): Promise<Page<article.ArticleListItem>> {
    const suite = curseur ? `?curseur=${encodeURIComponent(curseur)}` : '';
    return article.ArticleListSchema.parse(
      await this.appeler('GET', `${article.PATHS.articles}${suite}`),
    );
  }

  async lire(id: string): Promise<article.ArticleOwn> {
    return article.ArticleOwnSchema.parse(await this.appeler('GET', article.articlePath(id)));
  }

  async modifier(
    id: string,
    patch: article.ArticlePatch,
    cle?: string,
  ): Promise<article.ArticleOwn> {
    return article.ArticleOwnSchema.parse(
      await this.appeler('PATCH', article.articlePath(id), { json: patch }, cle),
    );
  }

  /** F1.2 (D1) — remplace la grille de l'article ; rend la fiche à jour. */
  async fixerGrille(id: string, grille: article.VariantGrid): Promise<article.ArticleOwn> {
    return article.ArticleOwnSchema.parse(
      await this.appeler('PUT', article.grillePath(id), { json: grille }),
    );
  }

  // ── V2-2 — promotion, copie, lot (F1.9, F1.8, F1.3) ─────────────────────

  /** F1.9 — lance ou change la promotion (un état cible) ; rend la fiche. */
  async lancerPromo(id: string, saisie: article.ArticlePromoSet): Promise<article.ArticleOwn> {
    return article.ArticleOwnSchema.parse(
      await this.appeler('PUT', article.PATHS.promotion(id), { json: saisie }),
    );
  }

  /** R-U11 — arrête la promotion : le prix d'avant revient. */
  async arreterPromo(id: string): Promise<article.ArticleOwn> {
    return article.ArticleOwnSchema.parse(
      await this.appeler('DELETE', article.PATHS.promotion(id)),
    );
  }

  /** F1.8 — une copie en brouillon ; la clé de l'appelant évite un doublon au renvoi. */
  async dupliquer(id: string, cle?: string): Promise<article.ArticleOwn> {
    return article.ArticleOwnSchema.parse(
      await this.appeler('POST', article.PATHS.dupliquer(id), undefined, cle),
    );
  }

  /** F1.3 — un brouillon par photo, sous la clé de l'appelant (renvoi sans doublon). */
  async creerLot(saisie: article.ArticleBatch, cle?: string): Promise<article.ArticleBatchResult> {
    return article.ArticleBatchResultSchema.parse(
      await this.appeler('POST', article.PATHS.lot, { json: saisie }, cle),
    );
  }

  // ── États et catégories (F1.7) ──────────────────────────────────────────

  /** RE-2 — l'état CIBLE ; rend la fiche à jour (et sa `publishedAt`). */
  async changerEtat(id: string, status: article.SettableStatus): Promise<article.ArticleOwn> {
    return article.ArticleOwnSchema.parse(
      await this.appeler('PATCH', article.PATHS.statut(id), { json: { status } }),
    );
  }

  /** D4 — la liste de référence d'un univers (publique, un jour de cache). */
  async categories(univers: string): Promise<readonly category.Category[]> {
    const q = new URLSearchParams({ univers });
    return category.CategoryListSchema.parse(
      await this.appeler('GET', `${category.PATHS.categories}?${q}`),
    ).categories;
  }

  // ── Le stock (F1.6) ─────────────────────────────────────────────────────

  /** RS-1 — une page de l'écran « Stock », la plus basse en premier. */
  async stock(filtre: stock.StockFilter, curseur?: string): Promise<Page<stock.StockRow>> {
    const q = new URLSearchParams({ filtre, ...(curseur ? { curseur } : {}) });
    return stock.StockListSchema.parse(await this.appeler('GET', `${stock.PATHS.stock}?${q}`));
  }

  /** RS-3, RS-4 — une quantité cible, son motif, le stock vu. Rend la ligne à jour. */
  async corrigerStock(id: string, saisie: stock.StockSet): Promise<stock.StockRow> {
    return stock.StockRowSchema.parse(
      await this.appeler('PUT', stock.variantePath(id), { json: saisie }),
    );
  }

  /** RS-6 — le seuil d'alerte d'une variante. */
  async fixerSeuil(id: string, seuil: number): Promise<stock.StockRow> {
    return stock.StockRowSchema.parse(
      await this.appeler('PUT', `${stock.variantePath(id)}/seuil`, {
        json: { threshold: seuil },
      }),
    );
  }

  /** RS-5 — l'historique d'une variante, du plus récent au plus ancien. */
  async mouvements(id: string, curseur?: string): Promise<Page<stock.StockMovement>> {
    const suite = curseur ? `?curseur=${encodeURIComponent(curseur)}` : '';
    return stock.StockMovementListSchema.parse(
      await this.appeler('GET', `${stock.variantePath(id)}/mouvements${suite}`),
    );
  }
}
