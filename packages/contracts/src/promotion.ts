/**
 * Contrat — la promotion boutique (V2-10 : F7.22, F7.8, F7.23, F7.26)
 *
 * Décidé le 2026-11-05 : la cible est « tout le monde » (les promotions
 * réservées attendent le rang client, F7.24) ; le montant fixe se retire de
 * **chaque article** ; la livraison offerte peut demander un minimum.
 *
 * R-U2 : une remise sur les articles est **posée sur l'article** pendant la
 * période (prix barré, comme F1.9) : le prix affiché partout est le prix
 * payé. La livraison offerte, elle, se calcule au panier (assiette distincte,
 * seule exception au non-cumul de R-U7).
 */
import { z } from 'zod';
import {
  PRICE_MIN_ARIARY,
  PROMO_DUREE_MAX_JOURS,
  PROMO_DUREE_MIN_MS,
  REMISE_MAX_POURCENT,
  REMISE_MIN_POURCENT,
} from './article.js';

export const DOMAINE = 'promotion' as const;

export const PROMOTION_TYPES = ['percentage', 'amount', 'free_shipping'] as const;
export type PromotionType = (typeof PROMOTION_TYPES)[number];

export const PROMOTION_SCOPES = ['shop', 'category', 'selection'] as const;
export type PromotionScope = (typeof PROMOTION_SCOPES)[number];

/** `draft` existe en base mais n'est pas utilisé : une promotion naît programmée ou active. */
export const PROMOTION_STATUSES = ['scheduled', 'active', 'ended', 'cancelled'] as const;
export type PromotionStatus = (typeof PROMOTION_STATUSES)[number];

/** R-U12 — au-delà, la boutique confirme explicitement (`confirmHighDiscount`). */
export const POURCENT_CONFIRMATION = 50;
/** Une sélection : cent articles au plus. */
export const SELECTION_MAX = 100;
/** F7.8 — une promotion se programme au plus soixante jours à l'avance. */
export const PROGRAMMATION_MAX_JOURS = 60;

/**
 * Le prix pendant la promotion, ou `null` si elle ne s'applique pas à ce
 * prix (rien à retirer, ou un prix sous le minimum). Entiers seulement
 * (R-U9) ; la remise en pourcentage est arrondie **en faveur de
 * l'acheteuse** (vers le haut), comme `discountOn`. Le serveur applique la
 * même formule en SQL (`promotion/promotions.ts`).
 */
export function prixPromo(prix: number, type: PromotionType, valeur: number): number | null {
  let nouveau: number;
  if (type === 'percentage') nouveau = prix - Math.ceil((prix * valeur) / 100);
  else if (type === 'amount') nouveau = prix - valeur;
  else return null;
  if (nouveau >= prix || nouveau < PRICE_MIN_ARIARY) return null;
  return nouveau;
}

const instant = z.iso.datetime({ offset: true });

export const PROMOTION_PROBLEMS = [
  'valeur_faible',
  'valeur_forte',
  'confirmation_requise',
  'perimetre_incomplet',
  'livraison_toute_boutique',
  'debut_passe',
  'debut_trop_loin',
  'duree_courte',
  'duree_longue',
  'livraison_pour_toutes',
] as const;
export type PromotionProblem = (typeof PROMOTION_PROBLEMS)[number];

/** `POST /boutique/promotions` et `POST /boutique/promotions/apercu`. */
export const PromotionCreateSchema = z
  .object({
    type: z.enum(PROMOTION_TYPES),
    /** Pour cent (`percentage`), ariary par article (`amount`) ; 0 pour `free_shipping`. */
    value: z.number().int().min(0).max(10_000_000),
    /** `free_shipping` seulement : dès ce montant d'articles ; `null` : sans minimum. */
    minOrderAriary: z.number().int().min(0).max(10_000_000).nullable().default(null),
    /** F7.8 — `null` : tout de suite. */
    startsAt: instant.nullable().default(null),
    endsAt: instant,
    scope: z.enum(PROMOTION_SCOPES),
    categoryId: z.uuid().nullable().default(null),
    articleIds: z.array(z.uuid()).max(SELECTION_MAX).default([]),
    /** F7.23 — prévenir les abonnées au lancement (coupable sur le résumé). */
    notifyFollowers: z.boolean().default(true),
    /** R-U12 — la boutique a confirmé une remise de plus de 50 %. */
    confirmHighDiscount: z.boolean().default(false),
    /**
     * V2-12 (F7.24) — réservée aux clientes de ce palier et des suivants ;
     * `null` : tout le monde. Une offre réservée n'est jamais posée sur
     * l'article : son prix dépend de qui regarde.
     */
    minTierId: z.uuid().nullable().default(null),
  })
  .strict();
export type PromotionCreate = z.infer<typeof PromotionCreateSchema>;
export type PromotionCreateInput = z.input<typeof PromotionCreateSchema>;

/**
 * Le premier problème de la saisie, vue de `maintenant`, ou `null`.
 * Appelée par le serveur ET par l'écran : le bouton s'éteint dès la frappe.
 */
export function problemePromotion(
  p: Pick<
    PromotionCreate,
    | 'type'
    | 'value'
    | 'startsAt'
    | 'endsAt'
    | 'scope'
    | 'categoryId'
    | 'articleIds'
    | 'confirmHighDiscount'
  > &
    Partial<Pick<PromotionCreate, 'minTierId'>>,
  maintenant: Date,
): PromotionProblem | null {
  if (p.type === 'percentage') {
    if (p.value < REMISE_MIN_POURCENT) return 'valeur_faible';
    if (p.value > REMISE_MAX_POURCENT) return 'valeur_forte';
    if (p.value > POURCENT_CONFIRMATION && !p.confirmHighDiscount) return 'confirmation_requise';
  }
  if (p.type === 'amount' && p.value < PRICE_MIN_ARIARY) return 'valeur_faible';
  if (p.type === 'free_shipping' && p.scope !== 'shop') return 'livraison_toute_boutique';
  if (p.type === 'free_shipping' && p.minTierId) return 'livraison_pour_toutes';
  if (p.scope === 'category' && !p.categoryId) return 'perimetre_incomplet';
  if (p.scope === 'selection' && p.articleIds.length === 0) return 'perimetre_incomplet';
  const grace = 5 * 60 * 1000;
  const debut = p.startsAt ? new Date(p.startsAt) : maintenant;
  if (debut.getTime() < maintenant.getTime() - grace) return 'debut_passe';
  if (debut.getTime() > maintenant.getTime() + PROGRAMMATION_MAX_JOURS * 86_400_000) {
    return 'debut_trop_loin';
  }
  const duree = new Date(p.endsAt).getTime() - debut.getTime();
  if (duree < PROMO_DUREE_MIN_MS - grace) return 'duree_courte';
  if (duree > PROMO_DUREE_MAX_JOURS * 86_400_000 + grace) return 'duree_longue';
  return null;
}

/** R-U10 — l'exemple que la boutique voit avant de lancer. */
export const PromotionExampleSchema = z.object({
  name: z.string(),
  priceAriary: z.number().int(),
  newPriceAriary: z.number().int(),
  commissionAriary: z.number().int(),
  netAriary: z.number().int(),
});
export type PromotionExample = z.infer<typeof PromotionExampleSchema>;

/** `POST /boutique/promotions/apercu` — ce qui se passera, sans rien écrire. */
export const PromotionPreviewSchema = z.object({
  /** L'article le plus cher du périmètre, ou `null` (livraison offerte, périmètre vide). */
  example: PromotionExampleSchema.nullable(),
  /** Les articles en ligne du périmètre. */
  articleCount: z.number().int().min(0),
  /** F7.26 — déjà dans une promotion plus avantageuse qui dure : ils la gardent. */
  betterPromoCount: z.number().int().min(0),
  /** Un prix trop bas pour la remise (il passerait sous 100 Ar) : inchangés. */
  tooLowCount: z.number().int().min(0),
  /** F7.23 — les abonnées qui gardent les promotions de la boutique. */
  followers: z.number().int().min(0),
  /** Taux de commission retenu pour l'exemple, en pour mille. */
  commissionPerMille: z.number().int().min(0),
});
export type PromotionPreview = z.infer<typeof PromotionPreviewSchema>;

/** Une promotion de la boutique, avec ses résultats (F7.23 : sans retour, on en abuse). */
export const PromotionSchema = z.object({
  id: z.uuid(),
  type: z.enum(PROMOTION_TYPES),
  value: z.number().int().min(0),
  minOrderAriary: z.number().int().min(0).nullable(),
  scope: z.enum(PROMOTION_SCOPES),
  categoryId: z.uuid().nullable(),
  startsAt: instant,
  endsAt: instant,
  status: z.enum(PROMOTION_STATUSES),
  notifyFollowers: z.boolean(),
  /** V2-12 (F7.24) — réservée à ce palier et aux suivants ; `null` : tout le monde. */
  minTier: z.object({ id: z.uuid(), name: z.string() }).nullable().default(null),
  /** Les articles portant aujourd'hui son prix barré (0 une fois finie). */
  articleCount: z.number().int().min(0),
  results: z.object({
    /** Abonnées prévenues. */
    notified: z.number().int().min(0),
    /** Dont celles qui ont ouvert la notification. */
    opened: z.number().int().min(0),
    /** Commandes payées qui portent la promotion. */
    orders: z.number().int().min(0),
    /** Leur montant d'articles. */
    salesAriary: z.number().int().min(0),
  }),
});
export type Promotion = z.infer<typeof PromotionSchema>;

export const PromotionListSchema = z.object({ elements: z.array(PromotionSchema) });
export type PromotionList = z.infer<typeof PromotionListSchema>;

/** La promotion en cours d'une boutique, telle que la vitrine l'annonce. */
export const ShopPromotionSchema = z.object({
  type: z.enum(PROMOTION_TYPES),
  value: z.number().int().min(0),
  minOrderAriary: z.number().int().min(0).nullable(),
  scope: z.enum(PROMOTION_SCOPES),
  endsAt: instant,
});
export type ShopPromotion = z.infer<typeof ShopPromotionSchema>;

export const PATHS = {
  promotions: '/boutique/promotions',
  apercu: '/boutique/promotions/apercu',
  promotion: (id = ':id') => `/boutique/promotions/${id}`,
  arret: (id = ':id') => `/boutique/promotions/${id}/arret`,
} as const;
