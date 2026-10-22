/**
 * F1.11 — le client de la vitrine publique (spec D1). **Sans compte** : aucun
 * jeton n'est envoyé, même si l'acheteuse est connectée — la vitrine est la
 * même pour tout le monde, et une réponse publique se met en cache.
 */
import { storefront, type Page } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { createCaller } from '@jp/identite';

export interface OptionsVitrine {
  readonly base: string;
  readonly language?: Language;
  readonly dataSaver?: boolean;
  readonly fetch?: typeof fetch;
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

  constructor(o: OptionsVitrine) {
    this.appeler = createCaller({ ...o, token: () => null });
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
      await this.appeler('GET', storefront.PATHS.article(id)),
    );
  }
}
