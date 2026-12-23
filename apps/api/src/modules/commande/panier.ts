/**
 * Commande — le panier (F3.1) et son récapitulatif (F3.2)
 *
 * Spec : docs/specs/F3.1-panier.md. **Aucune table** : le panier est la
 * projection des réservations actives du compte (F1.16 §3). Une table de
 * panier serait une seconde vérité sur ce qui est réservé.
 *
 * Ordre d'exécution de `lire` :
 *   1. les réservations actives non échues (moteur de stock) ;
 *   2. leurs variantes, articles, première photo et boutique — en une
 *      requête ; une boutique ou un article supprimé sort du panier ;
 *   3. le groupement par boutique, dans l'ordre de la plus ancienne ligne ;
 *   4. avec une adresse : les frais de chaque boutique (F3.5) ;
 *   5. `recapituler` — les montants, en entiers, ici et nulle part ailleurs.
 */
import { shipping, type cart as contrat } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { add, ariary, multiply, ZERO } from '@jp/money';
import type { PrismaClient } from '../../genere/prisma/client.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { service as catalogue } from '../catalogue/index.js';
import { resumeBoutique, SELECT_RESUME_BOUTIQUE } from '../identite/index.js';
import { service as livraison } from '../livraison/index.js';
import { service as promotion } from '../promotion/index.js';
import { reservations } from '../stock/index.js';

/** Une ligne avant calcul : tout, sauf son total. */
export type LigneBrute = Omit<contrat.CartLine, 'lineTotalAriary'>;

/** Un groupe avant calcul : la boutique, ses lignes, ses frais. */
export interface GroupeBrut {
  readonly shop: contrat.CartGroup['shop'];
  readonly lines: readonly LigneBrute[];
  readonly delivery: contrat.CartDelivery;
  /** F5.9 — le délai annoncé et la date estimée, calculés par `lire` (horloge). */
  readonly shippingDelay: contrat.CartGroup['shippingDelay'];
  readonly deliveredBy: contrat.CartGroup['deliveredBy'];
  /**
   * V2-10 (F7.22) — la livraison offerte en cours : dès ce montant
   * d'articles (0 : sans minimum) ; `null` ou absent : aucune offre.
   */
  readonly livraisonOfferteDes?: number | null;
}

/**
 * RB7 — **le seul calcul de montants du panier**. Pur : ni base, ni horloge.
 * Ligne = prix × quantité ; groupe = somme des lignes + frais ; panier =
 * somme des groupes. Un frais inconnu (pas d'adresse, pas livré) rend le
 * total du groupe — et celui du panier — `null`, jamais un total partiel.
 * V2-10 — la livraison offerte retire les frais entiers quand le sous-total
 * atteint le minimum (R-U7 : assiette distincte des remises d'articles).
 */
export function recapituler(
  groupes: readonly GroupeBrut[],
  addressId: string | null,
): contrat.Cart {
  const groups = groupes.map((g): contrat.CartGroup => {
    const lines = g.lines.map((l) => ({
      ...l,
      lineTotalAriary: multiply(ariary(l.unitPriceAriary), l.reservation.quantity) as number,
    }));
    const sousTotal = add(...lines.map((l) => ariary(l.lineTotalAriary)));
    const des = g.livraisonOfferteDes ?? null;
    const offerte =
      g.delivery.status === 'livrable' && des !== null && sousTotal >= des
        ? g.delivery.amountAriary
        : 0;
    return {
      shop: g.shop,
      lines,
      subtotalAriary: sousTotal,
      delivery: g.delivery,
      shippingDiscountAriary: offerte,
      freeShippingFromAriary: des,
      shippingDelay: g.shippingDelay,
      deliveredBy: g.deliveredBy,
      totalAriary:
        g.delivery.status === 'livrable'
          ? add(sousTotal, ariary(g.delivery.amountAriary - offerte))
          : null,
    };
  });
  const tousConnus = groups.every((g) => g.delivery.status === 'livrable');
  const sousTotal = add(ZERO, ...groups.map((g) => ariary(g.subtotalAriary)));
  const frais = tousConnus
    ? add(
        ZERO,
        ...groups.map((g) =>
          ariary(g.delivery.status === 'livrable' ? g.delivery.amountAriary : 0),
        ),
      )
    : null;
  const offertes = groups.reduce((n, g) => n + g.shippingDiscountAriary, 0);
  return {
    addressId,
    groups,
    lineCount: groups.reduce((n, g) => n + g.lines.length, 0),
    subtotalAriary: sousTotal,
    deliveryAriary: frais,
    shippingDiscountAriary: offertes,
    totalAriary: frais === null ? null : add(sousTotal, ariary(frais - offertes)),
    payments: groups.length,
  };
}

/** F3.5 → F3.2 — la réponse du calcul de frais, dans la forme du panier. */
function versLivraison(f: Awaited<ReturnType<typeof livraison.frais>>): contrat.CartDelivery {
  return f.deliverable
    ? {
        status: 'livrable',
        zone: f.zone,
        amountAriary: f.amountAriary,
        transitDays: f.transitDays,
      }
    : { status: 'nonLivrable', zone: f.zone };
}

/**
 * `GET /panier` — le panier du compte. Une adresse qui n'est pas au compte
 * (ou supprimée) : 404, par le calcul de frais (RZ-5) — dès qu'il y a une
 * boutique à chiffrer.
 */
export async function lire(
  db: PrismaClient,
  stockage: Stockage,
  userId: string,
  q: contrat.CartQuery,
  langue: Language,
  maintenant: Date = new Date(),
  /** F3.7 — une seule boutique : la commande reprend exactement son groupe. */
  seulement?: string,
): Promise<contrat.Cart> {
  const addressId = q.adresse ?? null;
  const actives = await reservations.activesDuCompte(db, userId, maintenant);
  if (actives.length === 0) return recapituler([], addressId);

  const variantes = await db.variant.findMany({
    where: {
      id: { in: [...new Set(actives.map((r) => r.variantId))] },
      article: { deletedAt: null, shop: { deletedAt: null } },
    },
    select: {
      id: true,
      taille: true,
      couleur: true,
      article: {
        select: {
          id: true,
          name: true,
          priceAriary: true,
          originalPriceAriary: true,
          promoEndsAt: true,
          photos: { select: { storageKey: true }, orderBy: { position: 'asc' }, take: 1 },
          shop: {
            select: {
              ...SELECT_RESUME_BOUTIQUE,
              averageShippingDelay: true,
              shippingDelaySample: true,
              declaredShippingDays: true,
            },
          },
        },
      },
    },
  });
  const parId = new Map(variantes.map((v) => [v.id, v]));

  // Une Map garde l'ordre d'insertion : les boutiques suivent leur plus
  // ancienne réservation, et les lignes le leur.
  const parBoutique = new Map<
    string,
    {
      shop: contrat.CartGroup['shop'];
      lines: LigneBrute[];
      shippingDelay: contrat.CartGroup['shippingDelay'];
    }
  >();
  for (const r of actives) {
    const v = parId.get(r.variantId);
    if (!v || (seulement && v.article.shop.id !== seulement)) continue;
    const a = v.article;
    const photo = a.photos[0];
    const groupe = parBoutique.get(a.shop.id) ?? {
      shop: resumeBoutique(a.shop),
      lines: [],
      shippingDelay: shipping.delaiAnnonce(a.shop),
    };
    groupe.lines.push({
      reservation: r,
      articleId: a.id,
      name: a.name,
      thumbUrl: photo ? catalogue.photo.urls(stockage, photo.storageKey).thumb : null,
      size: v.taille,
      color: v.couleur,
      unitPriceAriary: a.priceAriary,
      // V2-2 (F1.9) — affiché barré, jamais facturé : la commande fige `unitPriceAriary`.
      originalPriceAriary: catalogue.promo.de(a)?.originalPriceAriary ?? null,
    });
    parBoutique.set(a.shop.id, groupe);
  }

  // V2-10 (F7.22) — la livraison offerte en cours de chaque boutique.
  const offertes = await promotion.promotions.livraisonOfferte(
    db,
    [...parBoutique.keys()],
    maintenant,
  );
  const groupes = await Promise.all(
    [...parBoutique.values()].map(async (g): Promise<GroupeBrut> => {
      const delivery: contrat.CartDelivery = addressId
        ? versLivraison(await livraison.frais(db, userId, { shopId: g.shop.id, addressId }, langue))
        : { status: 'sansAdresse' };
      // F5.9 (RD-3) — une date seulement si le délai et l'adresse sont connus.
      const deliveredBy =
        g.shippingDelay && delivery.status === 'livrable'
          ? shipping.livreVers(maintenant, g.shippingDelay.days, delivery.transitDays)
          : null;
      return { ...g, delivery, deliveredBy, livraisonOfferteDes: offertes.get(g.shop.id) ?? null };
    }),
  );
  return recapituler(groupes, addressId);
}
