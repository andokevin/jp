/**
 * Litige — les avis vérifiés (F6.1)
 *
 * Spec : docs/specs/F6.1-avis.md. **Seule une acheteuse qui a payé et reçu
 * peut noter** (R-T7) : c'est ce qui distingue un avis JP d'un commentaire
 * Facebook. L'avis est attaché à la commande (unique), pas à l'article : il
 * prouve l'achat, et une commande ne se note qu'une fois.
 *
 * Ordre d'exécution de `creer` : la commande lue (l'acheteuse, reçue,
 * RV-1) ; dans une transaction, l'avis (l'unicité de `order_id` tranche un
 * double envoi, RV-3) et la boutique prévenue.
 */
import type { dispute as contrat } from '@jp/contracts';
import { translate, type Language } from '@jp/i18n';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { estUuid } from '../../plateforme/uuid.js';
import { service as notification } from '../notification/index.js';
import { ERREURS } from './erreurs.js';

const OPTIONS_TX = { maxWait: 10_000, timeout: 15_000 } as const;

const SELECT_AVIS = {
  id: true,
  orderId: true,
  note: true,
  sizeFit: true,
  text: true,
  createdAt: true,
} as const;

type Avis = {
  readonly id: string;
  readonly orderId: string;
  readonly note: number;
  readonly sizeFit: contrat.SizeFit | null;
  readonly text: string | null;
  readonly createdAt: Date;
};

const vue = (a: Avis): contrat.MyReview => ({
  id: a.id,
  orderId: a.orderId,
  note: a.note,
  sizeFit: a.sizeFit,
  text: a.text,
  createdAt: a.createdAt.toISOString(),
});

/** La commande de l'acheteuse, avec sa boutique et son premier article ; sinon 404. */
async function commandeDe(db: PrismaClient, userId: string, orderId: string) {
  if (!estUuid(orderId)) throw erreurs.introuvable();
  const o = await db.salesOrder.findFirst({
    where: { id: orderId, buyerId: userId },
    select: {
      id: true,
      numero: true,
      status: true,
      lignes: {
        orderBy: { createdAt: 'asc' },
        take: 1,
        select: {
          shop: { select: { id: true, userId: true } },
          variant: { select: { articleId: true } },
        },
      },
    },
  });
  const l = o?.lignes[0];
  if (!o || !l) throw erreurs.introuvable();
  return { ...o, shopId: l.shop.id, shopUserId: l.shop.userId, articleId: l.variant.articleId };
}

/** `GET /commandes/:id/avis` — l'avis laissé sur la commande ; 404 s'il n'y en a pas. */
export async function lireMien(
  db: PrismaClient,
  userId: string,
  orderId: string,
): Promise<contrat.MyReview> {
  await commandeDe(db, userId, orderId);
  const a = await db.review.findUnique({ where: { orderId }, select: SELECT_AVIS });
  if (!a) throw erreurs.introuvable();
  return vue(a);
}

/** `POST /commandes/:id/avis` — RV-1 à RV-4. */
export async function creer(
  db: PrismaClient,
  userId: string,
  orderId: string,
  saisie: contrat.ReviewCreate,
  maintenant: Date = new Date(),
): Promise<contrat.MyReview> {
  const o = await commandeDe(db, userId, orderId);
  // RV-1 — payée ET reçue : confirmée par l'acheteuse.
  if (o.status !== 'confirmed') throw ERREURS.AVIS_IMPOSSIBLE();
  try {
    const a = await db.$transaction(async (tx) => {
      const cree = await tx.review.create({
        data: {
          orderId,
          authorId: userId,
          shopId: o.shopId,
          articleId: o.articleId,
          note: saisie.note,
          sizeFit: saisie.sizeFit,
          text: saisie.text?.trim() ? saisie.text.trim() : null,
          createdAt: maintenant,
        },
        select: SELECT_AVIS,
      });
      const u = await tx.user.findUnique({
        where: { id: o.shopUserId },
        select: { language: true },
      });
      const langue = (u?.language ?? 'mg') as Language;
      await notification.notifier(tx, {
        destinataireId: o.shopUserId,
        type: 'avis.recu',
        titre: translate('notification.review_received.title', langue),
        corps: translate('notification.review_received.body', langue, {
          number: o.numero,
          note: saisie.note,
        }),
        donnees: { orderId },
      });
      return cree;
    }, OPTIONS_TX);
    return vue(a);
  } catch (e) {
    // RV-3 — une commande ne se note qu'une fois.
    if ((e as { code?: string } | null)?.code === 'P2002') throw ERREURS.AVIS_DEJA_LAISSE();
    throw e;
  }
}
