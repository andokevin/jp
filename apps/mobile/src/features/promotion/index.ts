/**
 * Mobile — promotion (V2-10 : F7.22, F7.8, F7.23, F7.26)
 *
 * Côté boutique : « Mes promotions » et « Nouvelle promotion » (aperçu du
 * net, R-U10). Côté acheteuse : la livraison offerte au panier et à la
 * commande, et l'annonce de la vitrine (`libelleOffre`).
 */
export const DOMAINE = 'promotion' as const;

export { ClientPromotions } from './api.js';
export { LIBELLES_PROMOTION, type LibellesPromotion } from './libelles.js';
export { usePromotions, type UsePromotions } from './hooks/usePromotions.js';
export { useNouvellePromotion, type UseNouvellePromotion } from './hooks/useNouvellePromotion.js';
export { EcranPromotions } from './ecrans/EcranPromotions.js';
export {
  EcranNouvellePromotion,
  type ArticleChoisissable,
} from './ecrans/EcranNouvellePromotion.js';
export { dateCourte, libelleOffre, resteAvantLivraisonOfferte } from './vue.js';
export { Puces } from './ecrans/Puces.js';
