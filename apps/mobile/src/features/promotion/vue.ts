/** V2-10 — les promotions côté écran, logique pure (sans React Native). */
import { promotion, type cart } from '@jp/contracts';
import { ariary, formatBare } from '@jp/money';

import type { LibellesPromotion } from './libelles.js';

export const montantAr = (n: number): string => formatBare(ariary(n));

/** « −20 % », « −5 000 Ar par article », « Livraison offerte dès 30 000 Ar ». */
export function libelleOffre(
  l: LibellesPromotion,
  p: Pick<promotion.ShopPromotion, 'type' | 'value' | 'minOrderAriary'>,
): string {
  if (p.type === 'percentage') return l.offre.percentage(p.value);
  if (p.type === 'amount') return l.offre.amount(montantAr(p.value));
  return p.minOrderAriary
    ? l.offre.freeShippingDes(montantAr(p.minOrderAriary))
    : l.offre.free_shipping;
}

/** « 12 déc. » — à l'heure de Madagascar. */
export function dateCourte(l: LibellesPromotion, iso: string): string {
  const d = new Date(new Date(iso).getTime() + 3 * 3_600_000);
  return `${d.getUTCDate()} ${l.mois[d.getUTCMonth()] ?? ''}`.trim();
}

/** R-U10 — la phrase du net, sur l'exemple que le serveur a choisi. */
export function texteNet(l: LibellesPromotion, e: promotion.PromotionExample): string {
  return l.net(
    e.name,
    montantAr(e.priceAriary),
    montantAr(e.newPriceAriary),
    montantAr(e.commissionAriary),
    montantAr(e.netAriary),
  );
}

export const DEBUTS = ['maintenant', 'demain', 'apresDemain'] as const;
export type Debut = (typeof DEBUTS)[number];
export const DUREES_JOURS = [1, 3, 7, 14, 30] as const;

/** Ce que l'écran tient pendant la saisie : des chaînes, comme les champs. */
export interface Formulaire {
  readonly type: promotion.PromotionType;
  readonly valeur: string;
  readonly minimum: string;
  readonly debut: Debut;
  readonly dureeJours: (typeof DUREES_JOURS)[number];
  readonly perimetre: 'shop' | 'selection';
  readonly articleIds: readonly string[];
  readonly prevenir: boolean;
  readonly confirmeForte: boolean;
  /** V2-12 (F7.24) — réservée à ce palier et aux suivants ; `null` : tout le monde. */
  readonly palier: string | null;
}

export const FORMULAIRE_VIDE: Formulaire = {
  type: 'percentage',
  valeur: '',
  minimum: '',
  debut: 'maintenant',
  dureeJours: 7,
  perimetre: 'shop',
  articleIds: [],
  prevenir: true,
  confirmeForte: false,
  palier: null,
};

/** « Demain 8 h » à l'heure de Madagascar (UTC+3), en instant UTC. */
export function huitHeures(maintenant: Date, joursPlusTard: number): Date {
  const local = new Date(maintenant.getTime() + 3 * 3_600_000);
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + joursPlusTard, 5),
  );
}

const entier = (s: string): number => {
  const n = Number(s.replace(/[\s.]/g, ''));
  return Number.isInteger(n) && n >= 0 ? n : 0;
};

/** La saisie telle que le serveur l'attend. */
export function saisieDe(f: Formulaire, maintenant: Date): promotion.PromotionCreateInput {
  const debut =
    f.debut === 'maintenant' ? null : huitHeures(maintenant, f.debut === 'demain' ? 1 : 2);
  const depart = debut ?? maintenant;
  const livraison = f.type === 'free_shipping';
  const minimum = entier(f.minimum);
  return {
    type: f.type,
    value: livraison ? 0 : entier(f.valeur),
    minOrderAriary: livraison && minimum > 0 ? minimum : null,
    startsAt: debut ? debut.toISOString() : null,
    endsAt: new Date(depart.getTime() + f.dureeJours * 86_400_000).toISOString(),
    scope: livraison ? 'shop' : f.perimetre,
    articleIds: !livraison && f.perimetre === 'selection' ? [...f.articleIds] : [],
    notifyFollowers: f.prevenir,
    confirmHighDiscount: f.confirmeForte,
    minTierId: f.palier,
  };
}

/** Le premier problème de la saisie, en mots — ou `null` : le bouton s'allume. */
export function problemeDe(l: LibellesPromotion, f: Formulaire, maintenant: Date): string | null {
  const s = promotion.PromotionCreateSchema.parse(saisieDe(f, maintenant));
  const p = promotion.problemePromotion(s, maintenant);
  return p ? l.problemes[p] : null;
}

/** La remise forte demande une case à cocher (R-U12). */
export function demandeConfirmation(f: Formulaire): boolean {
  return f.type === 'percentage' && entier(f.valeur) > promotion.POURCENT_CONFIRMATION;
}

/** Les promotions qu'on peut encore arrêter. */
export const arretable = (p: promotion.Promotion): boolean =>
  p.status === 'active' || p.status === 'scheduled';

/**
 * Le panier — ce qui manque pour la livraison offerte, ou `null` (offerte
 * déjà, ou aucune offre, ou frais inconnus).
 */
export function resteAvantLivraisonOfferte(g: cart.CartGroup): number | null {
  if (g.freeShippingFromAriary === null || g.shippingDiscountAriary > 0) return null;
  if (g.delivery.status !== 'livrable' || g.delivery.amountAriary === 0) return null;
  const reste = g.freeShippingFromAriary - g.subtotalAriary;
  return reste > 0 ? reste : null;
}
