/**
 * Commande — l'annulation par l'acheteuse (F3.8)
 *
 * Spec : docs/specs/F3.8-annulation-acheteuse.md.
 *
 * Ordre d'exécution de `annulerParAcheteuse`, dans une transaction :
 *   1. la commande verrouillée (`FOR UPDATE`), à l'acheteuse ; déjà annulée
 *      ou remboursée → rendue telle quelle (RA-4) ; partie → refus (RA-3) ;
 *   2. en attente de paiement → réservations rendues (même suspendues),
 *      `cancelled` (RA-1) ;
 *   3. payée, en attente du seuil, en préparation → chaque pièce remise en
 *      vente, `refunded`, et le grand livre : les crédits de l'encaissement
 *      contre-passés, un remboursement dû à l'acheteuse (RA-2) ;
 *   4. qui, quand, pourquoi ; la boutique prévenue.
 *
 * Le passage en expédition (F5.2) prendra le même verrou : une annulation et
 * une expédition simultanées ne peuvent pas réussir toutes les deux (RA-5).
 */
import { order as contrat } from '@jp/contracts';
import { translate, type Language } from '@jp/i18n';
import type { Prisma, PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { estUuid } from '../../plateforme/uuid.js';
import { reservations } from '../stock/index.js';
import { SELECT_COMMANDE, vue } from './commandes.js';
import { ERREURS } from './erreurs.js';
import { changerStatut } from './machine.js';

const OPTIONS_TX = { maxWait: 10_000, timeout: 15_000 } as const;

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

/** `POST /commandes/:id/annuler` — RA-1 à RA-5. */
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
    const [o] = await tx.$queryRaw<{ status: contrat.OrderStatus; numero: string }[]>`
      SELECT status, numero FROM sales_order
       WHERE id = ${orderId}::uuid AND buyer_id = ${userId}::uuid
         FOR UPDATE`;
    if (!o) throw erreurs.introuvable();
    // RA-4 — rejouée (double appui, réseau) : rien de plus.
    if (o.status === 'cancelled' || o.status === 'refunded') return;
    if (!contrat.peutAnnulerAcheteuse(o.status)) throw ERREURS.COMMANDE_EXPEDIEE();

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
      // RA-2 — payée, jamais partie : en vente à nouveau, remboursement dû.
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
      await contrePasser(tx, orderId, userId);
    }

    await tx.salesOrder.update({
      where: { id: orderId },
      data: { cancelledAt: maintenant, cancelledBy: 'buyer', cancelReason: saisie.reason ?? null },
    });

    // La boutique est prévenue, dans sa langue.
    const [b] = await tx.$queryRaw<{ user_id: string; language: string }[]>`
      SELECT s.user_id, u.language
        FROM order_line l JOIN shop s ON s.id = l.shop_id JOIN app_user u ON u.id = s.user_id
       WHERE l.order_id = ${orderId}::uuid LIMIT 1`;
    if (b) {
      const lb = b.language as Language;
      await tx.notification.create({
        data: {
          recipientId: b.user_id,
          type: 'commande.annulee',
          channel: 'in_app',
          title: translate('notification.order_cancelled_buyer.title', lb),
          body: translate('notification.order_cancelled_buyer.body', lb, { number: o.numero }),
          data: { orderId },
        },
      });
    }
  }, OPTIONS_TX);

  const lue = await db.salesOrder.findUniqueOrThrow({
    where: { id: orderId },
    select: SELECT_COMMANDE,
  });
  return vue(stockage, lue);
}
