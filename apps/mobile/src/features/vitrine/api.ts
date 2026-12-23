/**
 * F1.11 — le client de la vitrine publique (spec D1). **Sans compte** : aucun
 * jeton n'est envoyé, même si l'acheteuse est connectée — la vitrine est la
 * même pour tout le monde, et une réponse publique se met en cache.
 *
 * V2-12 (F7.24) — une exception, la fiche : connectée, elle porte SON prix
 * de palier. Le jeton ne part qu'avec elle (`jetonFiche`).
 */
import { storefront, type Page } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { createCaller } from '@jp/identite';

export interface OptionsVitrine {
  readonly base: string;
  readonly language?: Language;
  readonly dataSaver?: boolean;
  readonly fetch?: typeof fetch;
  /** V2-12 — le jeton de la session, pour la fiche seulement ; absent : anonyme. */
  readonly jetonFiche?: () => string | null;
}

const requete = (curseur: string | undefined, taille?: number) => {
  const q = new URLSearchParams();
  if (curseur) q.set('curseur', curseur);
  if (taille) q.set('taille', String(taille));
  const s = q.toString();
  return s ? `?${s}` : '';
};

export class ClientVitrine {
  private readonly appeler: ReturnType<typeof createCaller>;
  private readonly appelerFiche: ReturnType<typeof createCaller>;

  constructor(o: OptionsVitrine) {
    this.appeler = createCaller({ ...o, token: () => null });
    this.appelerFiche = createCaller({ ...o, token: o.jetonFiche ?? (() => null) });
  }

  async vitrine(ref: string): Promise<storefront.Storefront> {
    return storefront.StorefrontSchema.parse(
      await this.appeler('GET', storefront.PATHS.storefront(ref)),
    );
  }

  async articles(ref: string, curseur?: string): Promise<Page<storefront.StorefrontTile>> {
    return storefront.StorefrontTilePageSchema.parse(
      await this.appeler('GET', `${storefront.PATHS.articles(ref)}${requete(curseur)}`),
    );
  }

  async avis(ref: string, curseur?: string): Promise<Page<storefront.StorefrontReview>> {
    return storefront.StorefrontReviewPageSchema.parse(
      await this.appeler('GET', `${storefront.PATHS.reviews(ref)}${requete(curseur)}`),
    );
  }

  async directs(ref: string, curseur?: string): Promise<storefront.StorefrontLives> {
    return storefront.StorefrontLivesSchema.parse(
      await this.appeler('GET', `${storefront.PATHS.lives(ref)}${requete(curseur)}`),
    );
  }

  async fiche(id: string): Promise<storefront.ArticlePublic> {
    return storefront.ArticlePublicSchema.parse(
      await this.appelerFiche('GET', storefront.PATHS.article(id)),
    );
  }
}
