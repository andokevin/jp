/**
 * Commande — l'annulation, par l'acheteuse (F3.8) ou par la boutique (F3.9)
 *
 * Specs : docs/specs/F3.8-annulation-acheteuse.md,
 * docs/specs/F3.9-annulation-boutique.md. **Un seul cœur** (`annuler`) : les
 * deux chemins ne diffèrent que par qui peut annuler quoi, le motif exigé et
 * qui est prévenu.
 *
 * Ordre d'exécution, dans une transaction :
 *   1. la commande verrouillée (`FOR UPDATE`) et visible de qui annule ;
 *      déjà annulée ou remboursée → rendue telle quelle (RA-4) ; statut hors
 *      de ce que ce côté peut annuler → refus (RA-3, RB-1) ;
 *   2. en attente de paiement (acheteuse seulement) → réservations rendues,
 *      même suspendues, `cancelled` (RA-1) ;
 *   3. payée, en attente du seuil, en préparation → chaque pièce remise en
 *      vente, `refunded`, et le grand livre : les crédits de l'encaissement
 *      contre-passés, un remboursement dû à l'acheteuse (RA-2, RB-2) ;
 *   4. qui, quand, pourquoi ; l'autre partie prévenue, dans sa langue.
 *
 * Le passage en expédition (F5.2) prendra le même verrou : une annulation et
 * une expédition simultanées ne peuvent pas réussir toutes les deux (RA-5).
 */
import { order as contrat } from '@jp/contracts';
import { translate, type Language, type MessageKey } from '@jp/i18n';
import { Prisma, type PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { estUuid } from '../../plateforme/uuid.js';
import { service as catalogue } from '../catalogue/index.js';
import { reservations } from '../stock/index.js';
import { SELECT_COMMANDE, vue } from './commandes.js';
import { ERREURS } from './erreurs.js';
import { changerStatut } from './machine.js';

const OPTIONS_TX = { maxWait: 10_000, timeout: 15_000 } as const;
const LISTE_MAX = 50;
const JOUR_MS = 86_400_000;

type Cote = 'buyer' | 'shop';

interface LigneRendue {
  readonly reservation_id: string | null;
  readonly variant_id: string;
  readonly quantity: number;
}

/**
 * RA-2 — l'argent de la commande : les crédits de l'encaissement (dû à la
 * boutique, commission) contre-passés par des débits, et un remboursement dû
 * à l'acheteuse. Le grand livre est en ajout seul : on n'efface rien, on écrit
 * l'inverse. Aucun paiement confirmé (cas limite) : rien à écrire.
 */
async function contrePasser(
  tx: Prisma.TransactionClient,
  orderId: string,
  buyerId: string,
): Promise<void> {
  const p = await tx.payment.findFirst({
    where: { orderId, status: 'confirmed' },
    orderBy: { createdAt: 'desc' },
    select: { id: true, amount: true, merchantReference: true },
  });
  if (!p) return;
  const reference = p.merchantReference ?? p.id;
  const credits = await tx.ledgerEntry.findMany({
    where: { paymentId: p.id, type: 'encaissement', direction: 'credit' },
    select: { account: true, holderId: true, amount: true },
  });
  for (const c of credits) {
    await tx.ledgerEntry.create({
      data: {
        paymentId: p.id,
        type: 'annulation',
        reference,
        amount: c.amount,
        direction: 'debit',
        account: c.account,
        holderId: c.holderId,
      },
    });
  }
  await tx.ledgerEntry.create({
    data: {
      paymentId: p.id,
      type: 'remboursement_du',
      reference,
      amount: p.amount,
      direction: 'credit',
      account: 'wallet',
      holderId: buyerId,
    },
  });
}

interface CommandeVerrouillee {
  readonly status: contrat.OrderStatus;
  readonly numero: string;
  readonly buyer_id: string;
  readonly shop_user_id: string;
}

/** Le cœur, sous le verrou de la commande déjà pris par l'appelant. */
async function annuler(
  tx: Prisma.TransactionClient,
  orderId: string,
  o: CommandeVerrouillee,
  par: Cote,
  motif: { readonly reason: string | null; readonly note: string | null },
  maintenant: Date,
): Promise<void> {
  // RA-4 — rejouée (double appui, réseau) : rien de plus.
  if (o.status === 'cancelled' || o.status === 'refunded') return;
  const permis =
    par === 'buyer'
      ? contrat.peutAnnulerAcheteuse(o.status)
      : contrat.peutAnnulerBoutique(o.status);
  if (!permis) throw ERREURS.COMMANDE_EXPEDIEE();

  const lignes = await tx.$queryRaw<LigneRendue[]>`
    SELECT reservation_id, variant_id, quantity FROM order_line
     WHERE order_id = ${orderId}::uuid
     ORDER BY variant_id, id`;

  if (o.status === 'awaiting_payment') {
    // RA-1 — rien n'a été payé : les pièces tenues sont rendues.
    for (const l of lignes) {
      if (l.reservation_id) {
        await reservations.libererPourCommande(tx, l.reservation_id, maintenant);
      }
    }
    await changerStatut(tx, orderId, 'awaiting_payment', 'cancelled');
  } else {
    // RA-2, RB-2 — payée, jamais partie : en vente à nouveau, remboursement dû.
    for (const l of lignes) {
      await reservations.remettreEnVente(
        tx,
        l.variant_id,
        l.quantity,
        `annulation:${orderId}`,
        maintenant,
      );
    }
    await changerStatut(tx, orderId, o.status, 'refunded');
    await contrePasser(tx, orderId, o.buyer_id);
  }

  await tx.salesOrder.update({
    where: { id: orderId },
    data: {
      cancelledAt: maintenant,
      cancelledBy: par,
      cancelReason: motif.reason,
      cancelNote: motif.note,
    },
  });

  // L'autre partie est prévenue, dans sa langue.
  const destinataire = par === 'buyer' ? o.shop_user_id : o.buyer_id;
  const cle = par === 'buyer' ? 'order_cancelled_buyer' : 'order_cancelled_shop';
  const u = await tx.user.findUnique({ where: { id: destinataire }, select: { language: true } });
  const langue = (u?.language ?? 'mg') as Language;
  await tx.notification.create({
    data: {
      recipientId: destinataire,
      type: 'commande.annulee',
      channel: 'in_app',
      title: translate(`notification.${cle}.title` as MessageKey, langue),
      body: translate(`notification.${cle}.body` as MessageKey, langue, { number: o.numero }),
      data: { orderId },
    },
  });
}

/** Les filtres de `verrouiller` : la commande de l'acheteuse, ou une commande de la boutique. */
const filtreAcheteuse = (userId: string) => Prisma.sql`o.buyer_id = ${userId}::uuid`;
const filtreBoutique = (shopId: string) =>
  Prisma.sql`EXISTS (SELECT 1 FROM order_line l
                      WHERE l.order_id = o.id AND l.shop_id = ${shopId}::uuid)`;

/** La commande verrouillée, avec ses deux parties. */
async function verrouiller(
  tx: Prisma.TransactionClient,
  orderId: string,
  filtre: Prisma.Sql,
): Promise<CommandeVerrouillee | undefined> {
  const [o] = await tx.$queryRaw<CommandeVerrouillee[]>`
    SELECT o.status, o.numero, o.buyer_id,
           (SELECT s.user_id FROM order_line l JOIN shop s ON s.id = l.shop_id
             WHERE l.order_id = o.id LIMIT 1) AS shop_user_id
      FROM sales_order o
     WHERE o.id = ${orderId}::uuid AND ${filtre}
       FOR UPDATE OF o`;
  return o;
}

async function relire(db: PrismaClient, stockage: Stockage, orderId: string) {
  const lue = await db.salesOrder.findUniqueOrThrow({
    where: { id: orderId },
    select: SELECT_COMMANDE,
  });
  return vue(stockage, lue);
}

// ── F3.8 — l'acheteuse ────────────────────────────────────────────────────────

/** `POST /commandes/:id/annuler` — RA-1 à RA-7. */
export async function annulerParAcheteuse(
  db: PrismaClient,
  stockage: Stockage,
  userId: string,
  orderId: string,
  saisie: contrat.OrderCancel,
  maintenant: Date = new Date(),
): Promise<contrat.Order> {
  if (!estUuid(orderId)) throw erreurs.introuvable();
  await db.$transaction(async (tx) => {
    const o = await verrouiller(tx, orderId, filtreAcheteuse(userId));
    if (!o) throw erreurs.introuvable();
    await annuler(
      tx,
      orderId,
      o,
      'buyer',
      { reason: saisie.reason ?? null, note: null },
      maintenant,
    );
  }, OPTIONS_TX);
  return relire(db, stockage, orderId);
}

// ── F3.9 — la boutique ────────────────────────────────────────────────────────

/** Les commandes que la boutique voit : payées et leur suite (RB-4). */
const VISIBLES_BOUTIQUE = [
  'paid',
  'awaiting_threshold',
  'preparing',
  'shipped',
  'delivered',
  'confirmed',
  'cancelled',
  'refunded',
] as const satisfies readonly contrat.OrderStatus[];

/**
 * `GET /boutique/commandes` — RB-4, RB-5 : les siennes, les plus récentes
 * d'abord (50) ; une commande jamais payée n'y est pas (rien à préparer). Et
 * le compte des 30 derniers jours : commandes reçues, annulations de sa main.
 */
export async function listerBoutique(
  db: PrismaClient,
  stockage: Stockage,
  userId: string,
  maintenant: Date = new Date(),
): Promise<contrat.ShopOrderList> {
  const { id: shopId } = await catalogue.boutique.exiger(db, userId);
  const depuis = new Date(maintenant.getTime() - 30 * JOUR_MS);
  const siennes = { lignes: { some: { shopId } } } as const;
  const [lignes, annulees, recues] = await Promise.all([
    db.salesOrder.findMany({
      where: { ...siennes, status: { in: [...VISIBLES_BOUTIQUE] } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: LISTE_MAX,
      select: SELECT_COMMANDE,
    }),
    db.salesOrder.count({
      where: { ...siennes, cancelledBy: 'shop', cancelledAt: { gte: depuis } },
    }),
    db.salesOrder.count({
      where: {
        ...siennes,
        status: { in: [...VISIBLES_BOUTIQUE] },
        createdAt: { gte: depuis },
      },
    }),
  ]);
  return {
    items: lignes.map((o) => vue(stockage, o)),
    cancelledByShop30d: annulees,
    orders30d: recues,
  };
}

/** `GET /boutique/commandes/:id` — une des siennes, payée ; sinon 404. */
export async function lireBoutique(
  db: PrismaClient,
  stockage: Stockage,
  userId: string,
  orderId: string,
): Promise<contrat.Order> {
  if (!estUuid(orderId)) throw erreurs.introuvable();
  const { id: shopId } = await catalogue.boutique.exiger(db, userId);
  const o = await db.salesOrder.findFirst({
    where: { id: orderId, lignes: { some: { shopId } }, status: { in: [...VISIBLES_BOUTIQUE] } },
    select: SELECT_COMMANDE,
  });
  if (!o) throw erreurs.introuvable();
  return vue(stockage, o);
}

/** `POST /boutique/commandes/:id/annuler` — RB-1 à RB-3. */
export async function annulerParBoutique(
  db: PrismaClient,
  stockage: Stockage,
  userId: string,
  orderId: string,
  saisie: contrat.ShopOrderCancel,
  maintenant: Date = new Date(),
): Promise<contrat.Order> {
  if (!estUuid(orderId)) throw erreurs.introuvable();
  const { id: shopId } = await catalogue.boutique.exiger(db, userId);
  await db.$transaction(async (tx) => {
    const o = await verrouiller(tx, orderId, filtreBoutique(shopId));
    // RB-4 — une commande jamais payée n'est pas visible de la boutique.
    if (!o || !(VISIBLES_BOUTIQUE as readonly string[]).includes(o.status)) {
      throw erreurs.introuvable();
    }
    await annuler(
      tx,
      orderId,
      o,
      'shop',
      { reason: saisie.reason, note: saisie.note ?? null },
      maintenant,
    );
  }, OPTIONS_TX);
  return relire(db, stockage, orderId);
}
