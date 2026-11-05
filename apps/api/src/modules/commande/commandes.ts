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
import { exploitation, order as contrat } from '@jp/contracts';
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

/** RC-4 — la commission JP figée sur chaque ligne, en pour mille. */
async function tauxCommission(tx: Prisma.TransactionClient): Promise<number> {
  const cle = 'taux_commission_defaut';
  const lu = await tx.setting.findUnique({ where: { cle }, select: { valeur: true } });
  const n = Number(lu?.valeur);
  if (lu && exploitation.validate(cle, lu.valeur) === null && Number.isInteger(n)) return n;
  return Number(exploitation.definition(cle)?.default ?? 0);
}

// ── La vue ──────────────────────────────────────────────────────────────────

export const SELECT_COMMANDE = {
  id: true,
  numero: true,
  status: true,
  subtotal: true,
  shippingFee: true,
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
    referralDiscountAriary: o.discount,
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
    // V2-9 (F7.12) — la réduction de filleule (R-U7, par ligne) et le bon de
    // marraine, s'ils sont à prendre. Ce que portent les commandes en attente
    // de cette boutique (rendues ou remplacées ci-dessous) reste à prendre.
    const avantages = await fidelite.parrainage.avantages(
      tx,
      userId,
      enAttente.map((o) => o.id),
      groupe.lines.map((l) => ({
        cle: l.reservation.id,
        quantite: l.reservation.quantity,
        prixUnitaire: l.unitPriceAriary,
        prixAvant: l.originalPriceAriary,
      })),
      maintenant,
    );
    const credit = avantages.bon?.amount ?? 0;
    const totalFinal = groupe.totalAriary - avantages.remise - credit;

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
    // V2-9 — la commission réduite d'une boutique marraine (première vente de sa filleule).
    const taux = await fidelite.parrainage.tauxCommission(
      tx,
      saisie.shopId,
      await tauxCommission(tx),
      maintenant,
    );
    const articles = await tx.article.findMany({
      where: { id: { in: groupe.lines.map((l) => l.articleId) } },
      select: { id: true, universeKey: true },
    });
    const univers = new Map(articles.map((a) => [a.id, a.universeKey]));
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
        // V2-9 — payés par JP ; CHECK total = sous-total + livraison − remise − bon.
        discount: avantages.remise,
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
            lineDiscount: avantages.remises.get(l.reservation.id) ?? 0,
            commissionPerMille: taux,
            paymentTermsMode: 'commission' as const,
          })),
        },
      },
      select: { id: true },
    });
    if (avantages.bon) await fidelite.parrainage.poserBon(tx, avantages.bon.id, cree.id);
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
