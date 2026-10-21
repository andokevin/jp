/**
 * Litige — le signalement d'un problème sur une commande (F6.3, F6.4)
 *
 * Spec : docs/specs/F6.3-signalement.md. **Personne n'arbitre, aucun argent
 * n'est retenu** (`DP-05`, `DP-07`) : un fil entre l'acheteuse et la boutique,
 * des photos, et un compteur public — `counts_in_score` — qui ne cesse de
 * compter que quand l'acheteuse dit que c'est réglé (la base l'impose :
 * `compteur_coherent`).
 *
 * Ordre d'exécution :
 *   `ouvrir` : la commande lue (l'acheteuse, colis parti, RS-1) ; dans une
 *     transaction, le dossier (un seul non résolu par commande : l'index
 *     unique tranche, RS-2) et son premier message ; la boutique prévenue.
 *   `ecrire` : le dossier verrouillé (`FOR UPDATE`), une des deux parties, pas
 *     résolu ; le message (ou la proposition de la boutique) ; la première
 *     réponse de la boutique fait passer « ouvert » → « en discussion » ;
 *     l'autre partie prévenue.
 *   `resoudre` : le dossier verrouillé, l'acheteuse seulement ; déjà résolu →
 *     rendu tel quel ; résolu, daté, ne compte plus ; la boutique prévenue.
 */
import { randomUUID } from 'node:crypto';
import { dispute as contrat, article } from '@jp/contracts';
import { translate, type Language, type MessageKey } from '@jp/i18n';
import type { Prisma, PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { estUuid } from '../../plateforme/uuid.js';
import { service as catalogue } from '../catalogue/index.js';
import { service as notification } from '../notification/index.js';
import { ERREURS } from './erreurs.js';

const OPTIONS_TX = { maxWait: 10_000, timeout: 15_000 } as const;

// ── Les photos (F6.4) ────────────────────────────────────────────────────────

/** La clé d'une photo : rangée sous son auteur, elle ne peut être jointe que par lui. */
const clePhoto = (userId: string, photoId: string) => `litiges/${userId}/${photoId}`;

/**
 * `POST /signalements/photos` — trois WebP, sans métadonnées (position GPS
 * comprise). Rien en base : la photo n'existe que jointe à un message.
 */
export async function envoyerPhoto(
  stockage: Stockage,
  userId: string,
  octets: Buffer,
): Promise<contrat.DisputePhoto> {
  const tailles = await catalogue.photo.reduire(octets);
  const id = randomUUID();
  const cle = clePhoto(userId, id);
  await Promise.all(
    (Object.entries(article.PHOTO_SIZES) as [article.PhotoSize, number][]).map(([nom, cote]) =>
      stockage.ecrire(`${cle}/${cote}.webp`, tailles[nom], 'image/webp'),
    ),
  );
  return { id, urls: catalogue.photo.urls(stockage, cle) };
}

// ── Les parties ──────────────────────────────────────────────────────────────

interface Partie {
  readonly orderId: string;
  readonly numero: string;
  readonly status: string;
  readonly universeKey: string;
  readonly role: 'buyer' | 'shop';
  readonly buyerId: string;
  readonly shopId: string;
  readonly shopUserId: string;
  /** Le nom de l'autre partie, pour l'écran. */
  readonly autreNom: string | null;
}

/** La commande, vue par l'une de ses deux parties ; sinon 404 (on ne dit pas qu'elle existe). */
async function partie(
  db: PrismaClient | Prisma.TransactionClient,
  userId: string,
  orderId: string,
): Promise<Partie> {
  if (!estUuid(orderId)) throw erreurs.introuvable();
  const o = await db.salesOrder.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      numero: true,
      status: true,
      universeKey: true,
      buyerId: true,
      buyer: { select: { firstName: true } },
      lignes: { take: 1, select: { shop: { select: { id: true, name: true, userId: true } } } },
    },
  });
  const shop = o?.lignes[0]?.shop;
  if (!o || !shop) throw erreurs.introuvable();
  const role = o.buyerId === userId ? 'buyer' : shop.userId === userId ? 'shop' : null;
  if (!role) throw erreurs.introuvable();
  return {
    orderId: o.id,
    numero: o.numero,
    status: o.status,
    universeKey: o.universeKey,
    role,
    buyerId: o.buyerId,
    shopId: shop.id,
    shopUserId: shop.userId,
    autreNom: role === 'buyer' ? shop.name : o.buyer.firstName,
  };
}

async function prevenir(
  tx: Prisma.TransactionClient,
  destinataire: string,
  quoi: 'opened' | 'message' | 'proposal' | 'resolved',
  p: Partie,
  disputeId: string,
): Promise<void> {
  const u = await tx.user.findUnique({ where: { id: destinataire }, select: { language: true } });
  const langue = (u?.language ?? 'mg') as Language;
  const cle = `notification.dispute_${quoi}`;
  await notification.notifier(tx, {
    destinataireId: destinataire,
    type: `signalement.${quoi}`,
    titre: translate(`${cle}.title` as MessageKey, langue),
    corps: translate(`${cle}.body` as MessageKey, langue, { number: p.numero }),
    donnees: { orderId: p.orderId, disputeId },
  });
}

// ── La vue ───────────────────────────────────────────────────────────────────

const SELECT_DOSSIER = {
  id: true,
  orderId: true,
  status: true,
  reason: true,
  countsInScore: true,
  createdAt: true,
  resolvedAt: true,
  messages: {
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      authorId: true,
      kind: true,
      text: true,
      attachments: true,
      createdAt: true,
    },
  },
} as const satisfies Prisma.OrderDisputeSelect;

type Dossier = Prisma.OrderDisputeGetPayload<{ select: typeof SELECT_DOSSIER }>;

const cles = (attachments: Prisma.JsonValue): string[] =>
  Array.isArray(attachments) ? attachments.filter((x): x is string => typeof x === 'string') : [];

function vue(stockage: Stockage, d: Dossier, p: Partie, userId: string): contrat.Dispute {
  return {
    id: d.id,
    orderId: d.orderId,
    number: p.numero,
    status: d.status,
    reason: d.reason,
    role: p.role,
    counterpart: { name: p.autreNom },
    countsInScore: d.countsInScore,
    openedAt: d.createdAt.toISOString(),
    resolvedAt: d.resolvedAt?.toISOString() ?? null,
    messages: d.messages.map((m) => ({
      id: m.id,
      mine: m.authorId === userId,
      kind: m.kind === 'proposition' ? 'proposition' : 'message',
      text: m.text,
      photos: cles(m.attachments).map((c) => catalogue.photo.urls(stockage, c)),
      at: m.createdAt.toISOString(),
    })),
  };
}

// ── Les gestes ───────────────────────────────────────────────────────────────

/** `GET /commandes/:id/signalement` — le dernier dossier de la commande ; 404 s'il n'y en a pas. */
export async function lire(
  db: PrismaClient,
  stockage: Stockage,
  userId: string,
  orderId: string,
): Promise<contrat.Dispute> {
  const p = await partie(db, userId, orderId);
  const d = await db.orderDispute.findFirst({
    where: { orderId },
    orderBy: { createdAt: 'desc' },
    select: SELECT_DOSSIER,
  });
  if (!d) throw erreurs.introuvable();
  return vue(stockage, d, p, userId);
}

const estViolationUnique = (e: unknown) =>
  (e as { code?: string } | null)?.code === 'P2002' ||
  /order_dispute_un_ouvert/.test(String((e as Error | null)?.message ?? ''));

/** `POST /commandes/:id/signalement` — RS-1 à RS-3. */
export async function ouvrir(
  db: PrismaClient,
  stockage: Stockage,
  userId: string,
  orderId: string,
  saisie: contrat.DisputeOpen,
  maintenant: Date = new Date(),
): Promise<contrat.Dispute> {
  const p = await partie(db, userId, orderId);
  // RS-1 — l'acheteuse, et un colis parti ; la boutique ne se signale pas elle-même.
  if (p.role !== 'buyer') throw erreurs.introuvable();
  if (!(contrat.SIGNALABLE as readonly string[]).includes(p.status)) {
    throw ERREURS.SIGNALEMENT_IMPOSSIBLE();
  }
  let id: string;
  try {
    id = await db.$transaction(async (tx) => {
      const d = await tx.orderDispute.create({
        data: {
          orderId,
          openedById: userId,
          shopId: p.shopId,
          universeKey: p.universeKey,
          reason: saisie.reason,
          createdAt: maintenant,
        },
        select: { id: true },
      });
      await tx.disputeMessage.create({
        data: {
          disputeId: d.id,
          authorId: userId,
          text: saisie.description,
          attachments: saisie.photoIds.map((x) => clePhoto(userId, x)),
          createdAt: maintenant,
        },
      });
      await prevenir(tx, p.shopUserId, 'opened', p, d.id);
      return d.id;
    }, OPTIONS_TX);
  } catch (e) {
    if (estViolationUnique(e)) throw ERREURS.DOSSIER_DEJA_OUVERT();
    throw e;
  }
  const d = await db.orderDispute.findUniqueOrThrow({ where: { id }, select: SELECT_DOSSIER });
  return vue(stockage, d, p, userId);
}

/** Le dossier verrouillé et la partie qui agit ; 404 hors des deux parties. */
async function verrouiller(tx: Prisma.TransactionClient, userId: string, disputeId: string) {
  if (!estUuid(disputeId)) throw erreurs.introuvable();
  const [d] = await tx.$queryRaw<{ order_id: string; status: contrat.DisputeStatus }[]>`
    SELECT order_id, status FROM order_dispute WHERE id = ${disputeId}::uuid FOR UPDATE`;
  if (!d) throw erreurs.introuvable();
  return { d, p: await partie(tx, userId, d.order_id) };
}

/** `POST /signalements/:id/messages` — RS-4, RS-5. */
export async function ecrire(
  db: PrismaClient,
  stockage: Stockage,
  userId: string,
  disputeId: string,
  saisie: contrat.DisputeMessageCreate,
  maintenant: Date = new Date(),
): Promise<contrat.Dispute> {
  const p = await db.$transaction(async (tx) => {
    const { d, p } = await verrouiller(tx, userId, disputeId);
    if (d.status === 'resolved') throw ERREURS.SIGNALEMENT_CLOS();
    if (saisie.proposition && p.role !== 'shop') throw ERREURS.PROPOSITION_RESERVEE();
    await tx.disputeMessage.create({
      data: {
        disputeId,
        authorId: userId,
        kind: saisie.proposition ? 'proposition' : 'message',
        text: saisie.text,
        attachments: saisie.photoIds.map((x) => clePhoto(userId, x)),
        createdAt: maintenant,
      },
    });
    // RS-4 — la boutique a répondu : on discute.
    if (p.role === 'shop' && d.status === 'open') {
      await tx.orderDispute.update({ where: { id: disputeId }, data: { status: 'discussing' } });
    }
    const autre = p.role === 'buyer' ? p.shopUserId : p.buyerId;
    await prevenir(tx, autre, saisie.proposition ? 'proposal' : 'message', p, disputeId);
    return p;
  }, OPTIONS_TX);
  const d = await db.orderDispute.findUniqueOrThrow({
    where: { id: disputeId },
    select: SELECT_DOSSIER,
  });
  return vue(stockage, d, p, userId);
}

/** `POST /signalements/:id/resoudre` — RS-6 : l'acheteuse dit que c'est réglé. */
export async function resoudre(
  db: PrismaClient,
  stockage: Stockage,
  userId: string,
  disputeId: string,
  maintenant: Date = new Date(),
): Promise<contrat.Dispute> {
  const p = await db.$transaction(async (tx) => {
    const { d, p } = await verrouiller(tx, userId, disputeId);
    if (p.role !== 'buyer') throw ERREURS.RESOLUTION_RESERVEE();
    if (d.status === 'resolved') return p;
    await tx.orderDispute.update({
      where: { id: disputeId },
      data: { status: 'resolved', countsInScore: false, resolvedAt: maintenant },
    });
    await prevenir(tx, p.shopUserId, 'resolved', p, disputeId);
    return p;
  }, OPTIONS_TX);
  const d = await db.orderDispute.findUniqueOrThrow({
    where: { id: disputeId },
    select: SELECT_DOSSIER,
  });
  return vue(stockage, d, p, userId);
}
