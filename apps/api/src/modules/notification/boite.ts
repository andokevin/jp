/**
 * Notification — la boîte de l'application (lot MVP 3, F13.3)
 *
 * Spec : docs/specs/F13.3-notifications.md. Les modules écrivent des lignes
 * `notification` (canal `in_app`) ; ici, on les rend lisibles et on les marque
 * lues. **La cible est calculée ici** : une même ligne « commande annulée »
 * mène l'acheteuse à « Ma commande » et la boutique à la commande reçue —
 * seul le serveur sait qui lit.
 *
 * Le module n'appelle personne (en-tête de la façade) : la commande est lue
 * directement en base, pour son seul `buyer_id`.
 */
import { notification as contrat } from '@jp/contracts';
import type { Prisma, PrismaClient } from '../../genere/prisma/client.js';

type Ligne = {
  readonly id: string;
  readonly type: string;
  readonly title: string;
  readonly body: string;
  readonly data: Prisma.JsonValue;
  readonly readAt: Date | null;
  readonly createdAt: Date;
};

const champ = (data: Prisma.JsonValue, cle: string): string | null => {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return null;
  const v = (data as Record<string, unknown>)[cle];
  return typeof v === 'string' ? v : null;
};

/** Où l'appui mène : la commande (côté acheteuse ou boutique), son fil de remise, l'article. */
function cible(
  n: Ligne,
  acheteuseDe: ReadonlyMap<string, string>,
  userId: string,
): contrat.NotificationItem['target'] {
  const orderId = champ(n.data, 'orderId');
  if (orderId) {
    const acheteuse = acheteuseDe.get(orderId);
    if (acheteuse === undefined) return null;
    const moi = acheteuse === userId;
    if (n.type.startsWith('remise.')) {
      return { kind: moi ? 'remise' : 'remiseBoutique', id: orderId };
    }
    return { kind: moi ? 'commande' : 'commandeRecue', id: orderId };
  }
  const articleId = champ(n.data, 'articleId');
  // V2-6 (F1.20) — une question à la boutique ouvre « Questions » ; une
  // réponse à l'acheteuse ouvre la fiche.
  if (articleId && n.type === 'question.nouvelle')
    return { kind: 'questionsBoutique', id: articleId };
  if (articleId && n.type === 'question.reponse') return { kind: 'article', id: articleId };
  // V2-7 (F7.4) — la taille est revenue : l'appui ouvre la fiche, pour réserver.
  if (articleId && n.type === 'stock.retour') return { kind: 'article', id: articleId };
  // V2-4a (F2.2) — une boutique suivie passe en direct : l'appui ouvre le direct.
  const liveStreamId = champ(n.data, 'liveStreamId');
  if (liveStreamId && n.type === 'abonnement.direct') return { kind: 'direct', id: liveStreamId };
  // V2-3 (F7.23) — une nouveauté ou une promotion d'une boutique suivie mène à l'article.
  if (articleId && (n.type.startsWith('reservation.') || n.type.startsWith('abonnement.'))) {
    return { kind: 'article', id: articleId };
  }
  return null;
}

/** `GET /notifications` — les 50 plus récentes de la boîte, et le compte des non lues. */
export async function lister(db: PrismaClient, userId: string): Promise<contrat.NotificationList> {
  const ou = { recipientId: userId, channel: 'in_app' as const };
  const [lignes, unread] = await Promise.all([
    db.notification.findMany({
      where: ou,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: contrat.NOTIFICATIONS_MAX,
      select: {
        id: true,
        type: true,
        title: true,
        body: true,
        data: true,
        readAt: true,
        createdAt: true,
      },
    }),
    db.notification.count({ where: { ...ou, readAt: null } }),
  ]);
  const commandes = [
    ...new Set(lignes.map((n) => champ(n.data, 'orderId')).filter((x): x is string => !!x)),
  ];
  const acheteuses = await db.salesOrder.findMany({
    where: { id: { in: commandes } },
    select: { id: true, buyerId: true },
  });
  const acheteuseDe = new Map(acheteuses.map((o) => [o.id, o.buyerId]));
  return {
    items: lignes.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      body: n.body,
      at: n.createdAt.toISOString(),
      read: n.readAt !== null,
      target: cible(n, acheteuseDe, userId),
    })),
    unread,
  };
}

/**
 * `POST /notifications/lues` — les siennes seulement ; sans liste, toutes.
 * Rejoué : rien de plus (une notification lue garde sa première date).
 */
export async function marquerLues(
  db: PrismaClient,
  userId: string,
  saisie: contrat.NotificationsRead,
  maintenant: Date = new Date(),
): Promise<{ readonly unread: number }> {
  await db.notification.updateMany({
    where: {
      recipientId: userId,
      channel: 'in_app',
      readAt: null,
      ...(saisie.ids ? { id: { in: saisie.ids } } : {}),
    },
    data: { readAt: maintenant, status: 'read' },
  });
  const unread = await db.notification.count({
    where: { recipientId: userId, channel: 'in_app', readAt: null },
  });
  return { unread };
}
