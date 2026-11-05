/**
 * Paiement — ce que JP doit, et ce qu'il verse (lot MVP 6, DP-07 amendé)
 *
 * Spec : docs/specs/F4.13-reversements.md. **v1 : un compte unique** — tout
 * l'argent arrive chez JP, qui reverse à la boutique ce qui lui est dû et
 * rembourse l'acheteuse quand il le faut. Le grand livre (ajout seul) en est
 * la seule source : on ne garde aucun solde, on le **recalcule**.
 *
 * Pour une boutique, par commande, le net de ses écritures (vente moins
 * annulation) :
 *   - **disponible** : commande reçue (confirmée) sans signalement ouvert ;
 *   - **en attente** : payée mais pas encore reçue, ou reçue avec un
 *     signalement ouvert (RS-3 : tant que ce n'est pas réglé) ;
 *   - moins ce qui est **déjà versé** (`reversement`, sans commande) ;
 *   - moins les **retraits demandés** pas encore versés (lot R) : leur montant
 *     est bloqué, il ne sert pas deux fois.
 *
 * Verser et rembourser ne se font que par la commande d'exploitation
 * (`scripts/argent.ts`), jamais par une route : une écriture d'argent n'a
 * pas d'interface publique.
 */
import { translate, type Language } from '@jp/i18n';
import { ariary, formatBare } from '@jp/money';
import { Prisma, type PrismaClient } from '../../genere/prisma/client.js';
import type { payment as contrat } from '@jp/contracts';
import { service as notification } from '../notification/index.js';

export const OPTIONS_TX = { maxWait: 10_000, timeout: 15_000 } as const;
const MOUVEMENTS_MAX = 50;

type Db = PrismaClient | Prisma.TransactionClient;

export interface SoldeBoutique {
  readonly shopId: string;
  readonly nom: string;
  readonly mobileMoney: string | null;
  readonly disponible: number;
  readonly enAttente: number;
  readonly verse: number;
  /** Lot R — les retraits demandés, pas encore versés (déjà retirés du disponible). */
  readonly enRetrait: number;
}

/** Les soldes, recalculés du grand livre ; une boutique, ou toutes celles qui ont un mouvement. */
export async function soldes(db: Db, shopId?: string): Promise<SoldeBoutique[]> {
  const filtre = shopId ? Prisma.sql`AND e.holder_id = ${shopId}::uuid` : Prisma.empty;
  const lignes = await db.$queryRaw<
    {
      shop_id: string;
      nom: string;
      mobile_money: string | null;
      disponible: number;
      en_attente: number;
      verse: number;
      en_retrait: number;
    }[]
  >`
    WITH nets AS (
      SELECT e.holder_id AS shop_id, o.status,
             EXISTS (SELECT 1 FROM order_dispute d
                      WHERE d.order_id = o.id AND d.status <> 'resolved') AS litige,
             SUM(CASE WHEN e.direction = 'credit' THEN e.amount ELSE -e.amount END)::int AS net
        FROM ledger_entry e
        JOIN payment p ON p.id = e.payment_id
        JOIN sales_order o ON o.id = p.order_id
       WHERE e.account = 'shop' AND e.holder_id IS NOT NULL ${filtre}
       GROUP BY e.holder_id, o.id, o.status
    ),
    verses AS (
      SELECT e.holder_id AS shop_id, SUM(e.amount)::int AS verse
        FROM ledger_entry e
       WHERE e.account = 'shop' AND e.type = 'reversement' AND e.direction = 'debit' ${filtre}
       GROUP BY e.holder_id
    ),
    bloques AS (
      SELECT w.shop_id, SUM(w.amount)::int AS en_retrait
        FROM withdrawal w
       WHERE w.status = 'requested' ${shopId ? Prisma.sql`AND w.shop_id = ${shopId}::uuid` : Prisma.empty}
       GROUP BY w.shop_id
    ),
    concernees AS (
      SELECT shop_id FROM nets UNION SELECT shop_id FROM verses UNION SELECT shop_id FROM bloques
    )
    SELECT s.id AS shop_id, s.name AS nom, s.mobile_money_msisdn AS mobile_money,
           (COALESCE((SELECT SUM(n.net) FROM nets n
                       WHERE n.shop_id = s.id AND n.status = 'confirmed' AND NOT n.litige), 0)
            - COALESCE(v.verse, 0) - COALESCE(b.en_retrait, 0))::int AS disponible,
           COALESCE((SELECT SUM(n.net) FROM nets n
                      WHERE n.shop_id = s.id
                        AND (n.status IN ('paid', 'awaiting_threshold', 'preparing', 'shipped', 'delivered')
                             OR (n.status = 'confirmed' AND n.litige))), 0)::int AS en_attente,
           COALESCE(v.verse, 0)::int AS verse,
           COALESCE(b.en_retrait, 0)::int AS en_retrait
      FROM concernees c
      JOIN shop s ON s.id = c.shop_id
      LEFT JOIN verses v ON v.shop_id = s.id
      LEFT JOIN bloques b ON b.shop_id = s.id
     ORDER BY s.name`;
  return lignes.map((l) => ({
    shopId: l.shop_id,
    nom: l.nom,
    mobileMoney: l.mobile_money,
    disponible: l.disponible,
    enAttente: l.en_attente,
    verse: l.verse,
    enRetrait: l.en_retrait,
  }));
}

const genre = (type: string): contrat.ShopMovementKind =>
  type === 'encaissement'
    ? 'sale'
    : type === 'annulation'
      ? 'cancellation'
      : type === 'reversement'
        ? 'payout'
        : 'other';

/** `GET /boutique/argent` — ce que JP doit à la boutique, et ses 50 derniers mouvements. */
export async function situation(db: PrismaClient, shopId: string): Promise<contrat.ShopMoney> {
  const [s] = await soldes(db, shopId);
  const mouvements = await db.ledgerEntry.findMany({
    where: { account: 'shop', holderId: shopId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: MOUVEMENTS_MAX,
    select: {
      id: true,
      type: true,
      amount: true,
      direction: true,
      reference: true,
      createdAt: true,
      payment: { select: { order: { select: { numero: true } } } },
    },
  });
  return {
    availableAriary: s?.disponible ?? 0,
    pendingAriary: s?.enAttente ?? 0,
    paidOutAriary: s?.verse ?? 0,
    movements: mouvements.map((m) => ({
      id: m.id,
      kind: genre(m.type),
      amountAriary: m.direction === 'credit' ? m.amount : -m.amount,
      orderNumber: m.payment?.order.numero ?? null,
      reference: m.type === 'reversement' ? m.reference : null,
      at: m.createdAt.toISOString(),
    })),
  };
}

/** Une erreur d'exploitation : lue par la personne qui lance la commande, en français. */
export class RefusArgent extends Error {
  override readonly name = 'RefusArgent';
}

const TYPES_NOTIFICATION = {
  payout_sent: 'argent.verse',
  refund_sent: 'argent.rembourse',
  withdrawal_refused: 'argent.retrait_refuse',
} as const;

/**
 * Prévient la personne, dans sa langue. `reference` : la référence du
 * virement — ou, pour un retrait refusé, son motif.
 */
export async function prevenir(
  tx: Prisma.TransactionClient,
  destinataire: string,
  cle: keyof typeof TYPES_NOTIFICATION,
  montant: number,
  reference: string,
) {
  const u = await tx.user.findUnique({ where: { id: destinataire }, select: { language: true } });
  const langue = (u?.language ?? 'mg') as Language;
  await notification.notifier(tx, {
    destinataireId: destinataire,
    type: TYPES_NOTIFICATION[cle],
    titre: translate(`notification.${cle}.title`, langue),
    corps: translate(`notification.${cle}.body`, langue, {
      amount: formatBare(ariary(montant)),
      reference,
    }),
  });
}

export function exigerMontant(montant: number, reference: string) {
  if (!Number.isInteger(montant) || montant <= 0) {
    throw new RefusArgent('Le montant est un entier d’ariary strictement positif.');
  }
  if (!reference.trim()) {
    throw new RefusArgent('La référence du virement mobile money est obligatoire.');
  }
}

/**
 * Inscrit un versement fait à la boutique (le virement mobile money est déjà
 * parti). **Rejoué avec la même référence : rien de plus.** Refusé au-delà du
 * disponible — jamais d'argent versé sur une commande pas encore reçue.
 */
export async function reverser(
  db: PrismaClient,
  shopId: string,
  montant: number,
  reference: string,
  maintenant: Date = new Date(),
): Promise<{ readonly deja: boolean; readonly disponibleApres: number }> {
  exigerMontant(montant, reference);
  return db.$transaction(async (tx) => {
    // Deux versements simultanés à la même boutique passent l'un après l'autre.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reversement:${shopId}`}))`;
    const deja = await tx.ledgerEntry.findFirst({
      where: { account: 'shop', holderId: shopId, type: 'reversement', reference },
      select: { id: true },
    });
    const [s] = await soldes(tx, shopId);
    if (deja) return { deja: true, disponibleApres: s?.disponible ?? 0 };
    const shop = await tx.shop.findUnique({ where: { id: shopId }, select: { userId: true } });
    if (!shop) throw new RefusArgent(`Boutique inconnue : ${shopId}.`);
    const disponible = s?.disponible ?? 0;
    if (montant > disponible) {
      throw new RefusArgent(`Montant ${montant} Ar supérieur au disponible (${disponible} Ar).`);
    }
    await tx.ledgerEntry.create({
      data: {
        type: 'reversement',
        reference,
        amount: montant,
        direction: 'debit',
        account: 'shop',
        holderId: shopId,
        createdAt: maintenant,
      },
    });
    await prevenir(tx, shop.userId, 'payout_sent', montant, reference);
    return { deja: false, disponibleApres: disponible - montant };
  }, OPTIONS_TX);
}

export interface RemboursementDu {
  readonly userId: string;
  readonly prenom: string | null;
  readonly telephone: string | null;
  readonly montant: number;
}

/** Ce que JP doit rendre à chaque acheteuse (`remboursement_du` moins `remboursement`). */
export async function remboursementsDus(db: Db, userId?: string): Promise<RemboursementDu[]> {
  const filtre = userId ? Prisma.sql`AND e.holder_id = ${userId}::uuid` : Prisma.empty;
  const lignes = await db.$queryRaw<
    { user_id: string; prenom: string | null; telephone: string | null; montant: number }[]
  >`
    SELECT u.id AS user_id, u.first_name AS prenom, u.phone AS telephone,
           SUM(CASE WHEN e.direction = 'credit' THEN e.amount ELSE -e.amount END)::int AS montant
      FROM ledger_entry e
      JOIN app_user u ON u.id = e.holder_id
     WHERE e.account = 'wallet' ${filtre}
     GROUP BY u.id, u.first_name, u.phone
    HAVING SUM(CASE WHEN e.direction = 'credit' THEN e.amount ELSE -e.amount END) > 0
     ORDER BY montant DESC`;
  return lignes.map((l) => ({
    userId: l.user_id,
    prenom: l.prenom,
    telephone: l.telephone,
    montant: l.montant,
  }));
}

/** Inscrit un remboursement fait à l'acheteuse ; rejoué avec la même référence : rien de plus. */
export async function rembourser(
  db: PrismaClient,
  userId: string,
  montant: number,
  reference: string,
  maintenant: Date = new Date(),
): Promise<{ readonly deja: boolean; readonly resteDu: number }> {
  exigerMontant(montant, reference);
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`remboursement:${userId}`}))`;
    const deja = await tx.ledgerEntry.findFirst({
      where: { account: 'wallet', holderId: userId, type: 'remboursement', reference },
      select: { id: true },
    });
    const du = (await remboursementsDus(tx, userId))[0]?.montant ?? 0;
    if (deja) return { deja: true, resteDu: du };
    if (montant > du) {
      throw new RefusArgent(`Montant ${montant} Ar supérieur à ce qui est dû (${du} Ar).`);
    }
    await tx.ledgerEntry.create({
      data: {
        type: 'remboursement',
        reference,
        amount: montant,
        direction: 'debit',
        account: 'wallet',
        holderId: userId,
        createdAt: maintenant,
      },
    });
    await prevenir(tx, userId, 'refund_sent', montant, reference);
    return { deja: false, resteDu: du - montant };
  }, OPTIONS_TX);
}
