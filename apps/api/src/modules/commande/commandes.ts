/**
 * Commande — création, lecture, liste (F3.7)
 *
 * Spec : docs/specs/F3.7-commande.md. **Une commande par boutique** (`DP-11`) :
 * elle reprend exactement le groupe que le panier affiche — même calcul
 * (`panier.lire`), donc le total présenté est le total figé (RB7).
 *
 * Ordre d'exécution de `creer`, dans une transaction :
 *   1. verrou consultatif (acheteuse, boutique) : deux validations
 *      simultanées passent l'une après l'autre ;
 *   2. la boutique vivante, non gelée, qui encaisse ;
 *   3. le groupe du panier pour cette boutique et cette adresse : vide,
 *      non livrable, ou une ligne en paiement → refus ;
 *   4. une commande `awaiting_payment` de cette boutique existe déjà :
 *      mêmes réservations et même total → rendue telle quelle ; sinon
 *      annulée (machine) — le panier a changé ;
 *   5. numéro (séquence), commission (réglage), puis la commande et ses
 *      lignes, chacune liée à sa réservation.
 */
import { order as contrat } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import type { Prisma, PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { estUuid } from '../../plateforme/uuid.js';
import { service as catalogue } from '../catalogue/index.js';
import { service as fidelite } from '../fidelite/index.js';
import {
  encaissementOuvertSql,
  resumeBoutique,
  SELECT_RESUME_BOUTIQUE,
} from '../identite/index.js';
import { ERREURS } from './erreurs.js';
import { changerStatut } from './machine.js';
import * as panier from './panier.js';

const OPTIONS_TX = { maxWait: 10_000, timeout: 15_000 } as const;
const LISTE_MAX = 50;

// ── La vue ──────────────────────────────────────────────────────────────────

export const SELECT_COMMANDE = {
  id: true,
  numero: true,
  status: true,
  subtotal: true,
  shippingFee: true,
  shippingDiscount: true,
  shopDiscount: true,
  // V2-9 — la réduction de parrainage et le bon.
  discount: true,
  walletCreditUsed: true,
  total: true,
  addressId: true,
  createdAt: true,
  cancelledAt: true,
  origin: true,
  cancelledBy: true,
  cancelReason: true,
  announcedDeliveryBy: true,
  // F6.1 — l'avis laissé sur la commande.
  avis: { select: { note: true } },
  // F6.3 — le dernier signalement, pour les deux écrans de commande.
  signalements: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: { id: true, status: true },
  },
  buyerId: true,
  // F5.2 — la frise : « Payée » (le paiement confirmé), puis les étapes déclarées.
  paiements: {
    where: { status: 'confirmed' },
    orderBy: { updatedAt: 'asc' },
    take: 1,
    select: { updatedAt: true },
  },
  expedition: {
    select: {
      declaredMethod: true,
      events: {
        orderBy: { occurredAt: 'asc' },
        select: { status: true, authorId: true, occurredAt: true },
      },
    },
  },
  lignes: {
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      quantity: true,
      unitPrice: true,
      lineDiscount: true,
      reservationId: true,
      shop: { select: SELECT_RESUME_BOUTIQUE },
      variant: {
        select: {
          taille: true,
          couleur: true,
          article: {
            select: {
              id: true,
              name: true,
              photos: { select: { storageKey: true }, orderBy: { position: 'asc' }, take: 1 },
            },
          },
        },
      },
    },
  },
} as const satisfies Prisma.SalesOrderSelect;

type LigneCommande = Prisma.SalesOrderGetPayload<{ select: typeof SELECT_COMMANDE }>;

const moyenDeclare = (m: string | null): contrat.ShippingMethod | null =>
  (contrat.SHIPPING_METHODS as readonly string[]).includes(m ?? '')
    ? (m as contrat.ShippingMethod)
    : null;

/**
 * F5.2 (R-L3) — la frise, la même pour les deux côtés : « Payée » à la
 * confirmation du paiement, puis chaque étape déclarée, avec son auteur.
 */
function frise(o: LigneCommande): contrat.TimelineStep[] {
  const paye = o.paiements[0];
  const etapes: contrat.TimelineStep[] = paye
    ? [{ status: 'paid', at: paye.updatedAt.toISOString(), by: null }]
    : [];
  for (const e of o.expedition?.events ?? []) {
    etapes.push({
      status: e.status,
      at: e.occurredAt.toISOString(),
      by: e.authorId === o.buyerId ? 'buyer' : 'shop',
    });
  }
  return etapes;
}

/** V2-12 — les remises d'une commande, par nature (R-U8 : nommées sur la facture). */
function repartition(o: {
  readonly discount: number;
  readonly shopDiscount: number;
  readonly lignes: readonly { readonly lineDiscount: number }[];
}) {
  const lignes = o.lignes.reduce((s, l) => s + l.lineDiscount, 0);
  const code = Math.max(0, o.discount - lignes);
  return {
    referralDiscountAriary: o.discount - o.shopDiscount,
    tierDiscountAriary: Math.max(0, o.shopDiscount - code),
    codeDiscountAriary: code,
  };
}

export function vue(stockage: Stockage, o: LigneCommande): contrat.Order {
  const premiere = o.lignes[0];
  if (!premiere) throw new Error(`commande sans ligne : ${o.id}`);
  return {
    id: o.id,
    number: o.numero,
    status: o.status,
    origin: o.origin,
    shop: resumeBoutique(premiere.shop),
    lines: o.lignes.map((l) => {
      const photo = l.variant.article.photos[0];
      return {
        id: l.id,
        articleId: l.variant.article.id,
        name: l.variant.article.name,
        thumbUrl: photo ? catalogue.photo.urls(stockage, photo.storageKey).thumb : null,
        size: l.variant.taille,
        color: l.variant.couleur,
        quantity: l.quantity,
        unitPriceAriary: l.unitPrice,
        lineTotalAriary: l.unitPrice * l.quantity,
        lineDiscountAriary: l.lineDiscount,
      };
    }),
    subtotalAriary: o.subtotal,
    shippingFeeAriary: o.shippingFee,
    shippingDiscountAriary: o.shippingDiscount,
    // V2-12 — qui paie quoi : le code = remises − remises de lignes ; l'offre
    // de palier = part boutique − code ; le parrainage = part JP.
    ...repartition(o),
    creditAriary: o.walletCreditUsed,
    totalAriary: o.total,
    addressId: o.addressId,
    createdAt: o.createdAt.toISOString(),
    cancellation:
      o.cancelledAt && (o.cancelledBy === 'buyer' || o.cancelledBy === 'shop')
        ? { by: o.cancelledBy, reason: o.cancelReason, at: o.cancelledAt.toISOString() }
        : null,
    timeline: frise(o),
    shippingMethod: moyenDeclare(o.expedition?.declaredMethod ?? null),
    announcedDeliveryBy: o.announcedDeliveryBy?.toISOString().slice(0, 10) ?? null,
    review: o.avis ? { note: o.avis.note } : null,
    dispute: o.signalements[0] ?? null,
  };
}

// ── Les opérations ─────────────────────────────────────────────────────────

/**
 * `POST /commandes` — RC-1 à RC-6. `creee: false` : la commande en attente
 * de paiement identique a été rendue (aucune écriture).
 */
export async function creer(
  db: PrismaClient,
  stockage: Stockage,
  userId: string,
  saisie: contrat.OrderCreate,
  langue: Language,
  maintenant: Date = new Date(),
): Promise<{ readonly creee: boolean; readonly commande: contrat.Order }> {
  const r = await db.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT 1 AS pris
        FROM pg_advisory_xact_lock(hashtextextended(${`commande:${userId}:${saisie.shopId}`}, 0))`;

    // F0.7 — le statut de vérification ne se lit que par la règle d'`identite`.
    const [boutique] = await tx.$queryRaw<{ gelee: boolean; encaisse: boolean }[]>`
      SELECT s.sales_frozen AS gelee, ${encaissementOuvertSql('s')} AS encaisse
        FROM shop s
       WHERE s.id = ${saisie.shopId}::uuid AND s.deleted_at IS NULL`;
    if (!boutique) throw erreurs.introuvable();
    if (boutique.gelee || !boutique.encaisse) throw ERREURS.ENCAISSEMENT_INDISPONIBLE();

    const vu = await panier.lire(
      db,
      stockage,
      userId,
      { adresse: saisie.addressId },
      langue,
      maintenant,
      saisie.shopId,
    );
    const groupe = vu.groups[0];
    if (!groupe) throw ERREURS.PANIER_VIDE();
    if (groupe.delivery.status !== 'livrable' || groupe.totalAriary === null) {
      throw ERREURS.NE_LIVRE_PAS_ICI();
    }
    if (groupe.lines.some((l) => l.reservation.suspended)) throw ERREURS.COMMANDE_EN_PAIEMENT();
    const reservees = groupe.lines.map((l) => l.reservation.id).sort();

    // RC-6 — une commande en attente de paiement pour cette boutique.
    const enAttente = await tx.salesOrder.findMany({
      where: {
        buyerId: userId,
        status: 'awaiting_payment',
        lignes: { some: { shopId: saisie.shopId } },
      },
      select: {
        id: true,
        total: true,
        addressId: true,
        lignes: { select: { reservationId: true } },
      },
    });
    // V2-12 (F7.24, R-U5) — l'offre de palier de chaque ligne, palier relu
    // maintenant : perdu depuis le panier, elle saute sans faire échouer la
    // commande. Payée par la boutique.
    const lesArticles = await tx.article.findMany({
      where: { id: { in: groupe.lines.map((l) => l.articleId) } },
      select: { id: true, universeKey: true, promotionId: true, categoryId: true },
    });
    const categories = new Map(lesArticles.map((a) => [a.id, a.categoryId]));
    const exclues = enAttente.map((o) => o.id);
    const palier = await fidelite.offres.pourLignes(
      tx,
      userId,
      saisie.shopId,
      groupe.lines.map((l) => ({
        cle: l.reservation.id,
        articleId: l.articleId,
        categoryId: categories.get(l.articleId) ?? null,
        quantite: l.reservation.quantity,
        prixUnitaire: l.unitPriceAriary,
        prixAvant: l.originalPriceAriary,
      })),
      maintenant,
    );
    // V2-9 (F7.12) — la réduction de filleule et le bon de marraine, s'ils sont
    // à prendre. R-U7 : sur chaque ligne, le parrainage ne prend la place de
    // l'offre de palier que s'il fait mieux — une seule remise par ligne. Ce
    // que portent les commandes en attente de cette boutique (rendues ou
    // remplacées ci-dessous) reste à prendre.
    const avantages = await fidelite.parrainage.avantages(
      tx,
      userId,
      exclues,
      groupe.lines.map((l) => ({
        cle: l.reservation.id,
        quantite: l.reservation.quantity,
        prixUnitaire: l.unitPriceAriary,
        prixAvant: l.originalPriceAriary,
        remisePalier: palier.remises.get(l.reservation.id)?.montant ?? 0,
      })),
      maintenant,
    );
    /** La remise retenue sur chaque ligne, et qui la paie. */
    const retenues = new Map<
      string,
      { montant: number; promotionId: string | null; boutique: boolean }
    >();
    for (const l of groupe.lines) {
      const cle = l.reservation.id;
      const parrainage = avantages.remises.get(cle);
      const offre = palier.remises.get(cle);
      if (parrainage)
        retenues.set(cle, { montant: parrainage, promotionId: null, boutique: false });
      else if (offre)
        retenues.set(cle, {
          montant: offre.montant,
          promotionId: offre.promotionId,
          boutique: true,
        });
    }
    const remisesBoutique = [...retenues.values()]
      .filter((r) => r.boutique)
      .reduce((s, r) => s + r.montant, 0);
    const credit = avantages.bon?.amount ?? 0;
    // V2-12 (F7.9) — le code personnel, posé tout seul, après le bon : jamais
    // une commande gratuite (100 Ar restent à payer).
    const resteArticles = groupe.subtotalAriary - avantages.remise - remisesBoutique - credit;
    const libre = await fidelite.offres.codeLibre(tx, userId, saisie.shopId, exclues, maintenant);
    const code = libre ? Math.max(0, Math.min(libre.amount, resteArticles - 100)) : 0;
    const remiseTotale = avantages.remise + remisesBoutique + code;
    const totalFinal =
      groupe.subtotalAriary +
      groupe.delivery.amountAriary -
      groupe.shippingDiscountAriary -
      remiseTotale -
      credit;

    for (const o of enAttente) {
      const siennes = o.lignes.map((l) => l.reservationId ?? '').sort();
      const identique =
        o.total === totalFinal &&
        o.addressId === saisie.addressId &&
        siennes.length === reservees.length &&
        siennes.every((r, k) => r === reservees[k]);
      if (identique) return { id: o.id, creee: false };
      await changerStatut(tx, o.id, 'awaiting_payment', 'cancelled');
    }

    const [{ n }] = await tx.$queryRaw<[{ n: bigint }]>`
      SELECT nextval('sales_order_numero_seq') AS n`;
    // RC-4, V2-9 — la commission figée, réduite pour une boutique marraine.
    const taux = await fidelite.parrainage.tauxBoutique(tx, saisie.shopId, maintenant);
    const articles = lesArticles;
    const univers = new Map(articles.map((a) => [a.id, a.universeKey]));
    const promotions = new Map(articles.map((a) => [a.id, a.promotionId]));
    const premiere = groupe.lines[0]!;
    // F3.14 — le direct de la réservation suit la commande (F11.7 en mesure le temps).
    const reservee = await tx.reservation.findUnique({
      where: { id: premiere.reservation.id },
      select: { directId: true },
    });

    const cree = await tx.salesOrder.create({
      data: {
        numero: n.toString(),
        buyerId: userId,
        status: 'awaiting_payment',
        // D5 — l'origine et l'univers de la plus ancienne ligne.
        origin: premiere.reservation.origin,
        directId: reservee?.directId ?? null,
        universeKey: univers.get(premiere.articleId) ?? 'mode',
        deliveryMode: 'home',
        addressId: saisie.addressId,
        subtotal: groupe.subtotalAriary,
        shippingFee: groupe.delivery.amountAriary,
        // V2-10 (F7.22) — la livraison offerte par la boutique, figée.
        shippingDiscount: groupe.shippingDiscountAriary,
        // V2-9 — payés par JP ; CHECK total = sous-total + livraison − remise − bon.
        // V2-9, V2-12 — remises d'articles (une par ligne) et code ; la part
        // de la boutique (offre de palier, code) dit qui paie.
        discount: remiseTotale,
        shopDiscount: remisesBoutique + code,
        walletCreditUsed: credit,
        total: totalFinal,
        // F5.9 (RD-4) — la promesse vue avant d'acheter, figée.
        announcedShippingDays: groupe.shippingDelay?.days ?? null,
        announcedDeliveryBy: groupe.deliveredBy ? new Date(groupe.deliveredBy) : null,
        lignes: {
          create: groupe.lines.map((l) => ({
            variantId: l.reservation.variantId,
            shopId: saisie.shopId,
            reservationId: l.reservation.id,
            quantity: l.reservation.quantity,
            unitPrice: l.unitPriceAriary,
            lineDiscount: retenues.get(l.reservation.id)?.montant ?? 0,
            // R-U7 — la promotion boutique qui a fait le prix figé, nommée sur la facture.
            // L'offre de palier retenue, sinon la promotion boutique du prix figé.
            promotionId:
              retenues.get(l.reservation.id)?.promotionId ?? promotions.get(l.articleId) ?? null,
            commissionPerMille: taux,
            paymentTermsMode: 'commission' as const,
          })),
        },
      },
      select: { id: true },
    });
    if (avantages.bon) await fidelite.parrainage.poserBon(tx, avantages.bon.id, cree.id);
    if (libre && code > 0) {
      await fidelite.offres.poserCode(tx, libre.promotionId, userId, cree.id, maintenant);
    }
    return { id: cree.id, creee: true };
  }, OPTIONS_TX);

  const o = await db.salesOrder.findUniqueOrThrow({ where: { id: r.id }, select: SELECT_COMMANDE });
  return { creee: r.creee, commande: vue(stockage, o) };
}

/** `GET /commandes/:id` — la sienne seulement ; celle d'une autre : 404. */
export async function lire(
  db: PrismaClient,
  stockage: Stockage,
  userId: string,
  id: string,
): Promise<contrat.Order> {
  if (!estUuid(id)) throw erreurs.introuvable();
  const o = await db.salesOrder.findFirst({
    where: { id, buyerId: userId },
    select: SELECT_COMMANDE,
  });
  if (!o) throw erreurs.introuvable();
  return vue(stockage, o);
}

/** `GET /commandes` — les siennes, les plus récentes d'abord (50 au plus). */
export async function lister(
  db: PrismaClient,
  stockage: Stockage,
  userId: string,
): Promise<contrat.OrderList> {
  const lignes = await db.salesOrder.findMany({
    where: { buyerId: userId, lignes: { some: {} } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: LISTE_MAX,
    select: SELECT_COMMANDE,
  });
  return { items: lignes.map((o) => vue(stockage, o)) };
}
