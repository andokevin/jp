/**
 * Commande — le fil de remise : où et quand le colis change de mains (F5.11)
 *
 * Spec : docs/specs/F5.11-fil-remise.md. **JP n'opère aucune logistique**
 * (`DP-04`) : l'acheteuse et la boutique conviennent elles-mêmes du lieu et du
 * moment, dans un fil dont chaque message est gardé (ajout seul).
 *
 * Ordre d'exécution d'une écriture (`dansLeFil`), dans une transaction :
 *   1. la commande verrouillée (`verrou.ts`), visible de l'une des parties ;
 *   2. le fil lu ; s'il existe, qui écrit doit être dans `participants` (RF-1) ;
 *   3. commande reçue, annulée ou remboursée → `FIL_FERME` (RF-2) ;
 *   4. pas encore de fil → il naît ici, avec ses deux participants (D2) ;
 *   5. le geste : un message, une proposition, un accord ;
 *   6. l'autre partie prévenue, dans sa langue (RF-6).
 * Puis le fil est relu, vu par qui a écrit.
 */
import { order as contrat } from '@jp/contracts';
import { translate, type Language, type MessageKey } from '@jp/i18n';
import type { Prisma, PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { estUuid } from '../../plateforme/uuid.js';
import { ERREURS } from './erreurs.js';
import {
  filtrePartie,
  verrouiller,
  VISIBLES_BOUTIQUE,
  type CommandeVerrouillee,
} from './verrou.js';

const OPTIONS_TX = { maxWait: 10_000, timeout: 15_000 } as const;
const MESSAGES_MAX = 100;
const JOUR_MS = 86_400_000;

/** RF-2 — de la commande payée à la livraison : on peut écrire. */
const OUVERTS: readonly contrat.OrderStatus[] = [
  'paid',
  'awaiting_threshold',
  'preparing',
  'shipped',
  'delivered',
];

const SELECT_FIL = {
  id: true,
  participants: true,
  agreedLocation: true,
  agreedTime: true,
  proposedBy: true,
  proposedAt: true,
  agreedAt: true,
} as const;

type FilLu = Prisma.HandoverThreadGetPayload<{ select: typeof SELECT_FIL }>;

/** `participants` est un JSON : on n'en garde que les identifiants. */
function participants(fil: { readonly participants: Prisma.JsonValue }): readonly string[] {
  return Array.isArray(fil.participants)
    ? fil.participants.filter((p): p is string => typeof p === 'string')
    : [];
}

async function prevenir(
  tx: Prisma.TransactionClient,
  destinataire: string | undefined,
  quoi: 'message' | 'proposed' | 'agreed',
  numero: string,
  orderId: string,
): Promise<void> {
  if (!destinataire) return;
  const u = await tx.user.findUnique({ where: { id: destinataire }, select: { language: true } });
  const langue = (u?.language ?? 'mg') as Language;
  const cle = `notification.handover_${quoi}`;
  await tx.notification.create({
    data: {
      recipientId: destinataire,
      type: `remise.${quoi}`,
      channel: 'in_app',
      title: translate(`${cle}.title` as MessageKey, langue),
      body: translate(`${cle}.body` as MessageKey, langue, { number: numero }),
      data: { orderId },
    },
  });
}

/** `GET /commandes/:id/remise` — le fil vu par qui le lit (D4). Un `GET` n'écrit rien. */
export async function lireFil(
  db: PrismaClient,
  userId: string,
  orderId: string,
): Promise<contrat.HandoverThread> {
  if (!estUuid(orderId)) throw erreurs.introuvable();
  const o = await db.salesOrder.findFirst({
    where: {
      id: orderId,
      status: { in: [...VISIBLES_BOUTIQUE] },
      OR: [{ buyerId: userId }, { lignes: { some: { shop: { userId } } } }],
    },
    select: {
      id: true,
      numero: true,
      status: true,
      buyerId: true,
      buyer: { select: { firstName: true } },
      lignes: { take: 1, select: { shop: { select: { name: true } } } },
      filRemise: {
        select: {
          ...SELECT_FIL,
          messages: {
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: MESSAGES_MAX,
            select: { id: true, authorId: true, text: true, createdAt: true },
          },
        },
      },
    },
  });
  if (!o) throw erreurs.introuvable();
  const fil = o.filRemise;
  // RF-1 — le fil écrit fait foi : qui n'est pas dans la liste ne le voit pas.
  if (fil && !participants(fil).includes(userId)) throw erreurs.introuvable();

  const estAcheteuse = o.buyerId === userId;
  return {
    orderId: o.id,
    number: o.numero,
    open: OUVERTS.includes(o.status),
    counterpart: {
      name: estAcheteuse ? (o.lignes[0]?.shop.name ?? null) : o.buyer.firstName,
    },
    point:
      fil?.proposedBy && fil.agreedLocation && fil.agreedTime && fil.proposedAt
        ? {
            location: fil.agreedLocation,
            time: fil.agreedTime.toISOString(),
            proposedByMe: fil.proposedBy === userId,
            proposedAt: fil.proposedAt.toISOString(),
            agreedAt: fil.agreedAt?.toISOString() ?? null,
          }
        : null,
    messages: (fil?.messages ?? [])
      .map((m) => ({
        id: m.id,
        mine: m.authorId === userId,
        text: m.text,
        at: m.createdAt.toISOString(),
      }))
      .reverse(),
  };
}

/** Une écriture dans le fil : étapes 1 à 4, puis le geste (en-tête). */
async function dansLeFil(
  db: PrismaClient,
  userId: string,
  orderId: string,
  geste: (
    tx: Prisma.TransactionClient,
    fil: FilLu,
    o: CommandeVerrouillee,
    autre: string | undefined,
  ) => Promise<void>,
): Promise<contrat.HandoverThread> {
  if (!estUuid(orderId)) throw erreurs.introuvable();
  await db.$transaction(async (tx) => {
    const o = await verrouiller(tx, orderId, filtrePartie(userId));
    if (!o || !(VISIBLES_BOUTIQUE as readonly string[]).includes(o.status)) {
      throw erreurs.introuvable();
    }
    let fil = await tx.handoverThread.findUnique({ where: { orderId }, select: SELECT_FIL });
    if (fil && !participants(fil).includes(userId)) throw erreurs.introuvable();
    if (!OUVERTS.includes(o.status)) throw ERREURS.FIL_FERME();
    // D2 — le fil naît à sa première écriture, sous le verrou : jamais deux.
    fil ??= await tx.handoverThread.create({
      data: { orderId, participants: [o.buyer_id, o.shop_user_id] },
      select: SELECT_FIL,
    });
    const autre = participants(fil).find((p) => p !== userId);
    await geste(tx, fil, o, autre);
  }, OPTIONS_TX);
  return lireFil(db, userId, orderId);
}

/** `POST /commandes/:id/remise/messages` — RF-5. */
export async function ecrire(
  db: PrismaClient,
  userId: string,
  orderId: string,
  saisie: contrat.HandoverMessageCreate,
  maintenant: Date = new Date(),
): Promise<contrat.HandoverThread> {
  return dansLeFil(db, userId, orderId, async (tx, fil, o, autre) => {
    await tx.handoverMessage.create({
      data: { threadId: fil.id, authorId: userId, text: saisie.text, createdAt: maintenant },
    });
    await prevenir(tx, autre, 'message', o.numero, orderId);
  });
}

/** RF-3 — dans le futur, à 60 jours au plus. */
function exigerMomentValide(moment: Date, maintenant: Date): void {
  const ecart = moment.getTime() - maintenant.getTime();
  if (ecart <= 0 || ecart > contrat.HANDOVER_HORIZON_DAYS * JOUR_MS) {
    throw ERREURS.MOMENT_HORS_DELAI();
  }
}

/** `PUT /commandes/:id/remise/point` — RF-3 : la nouvelle proposition remplace l'ancienne. */
export async function proposer(
  db: PrismaClient,
  userId: string,
  orderId: string,
  saisie: contrat.HandoverPointPropose,
  maintenant: Date = new Date(),
): Promise<contrat.HandoverThread> {
  const moment = new Date(saisie.time);
  exigerMomentValide(moment, maintenant);
  return dansLeFil(db, userId, orderId, async (tx, fil, o, autre) => {
    if (fil.agreedAt) throw ERREURS.POINT_CONVENU();
    await tx.handoverThread.update({
      where: { id: fil.id },
      data: {
        agreedLocation: saisie.location,
        agreedTime: moment,
        proposedBy: userId,
        proposedAt: maintenant,
      },
    });
    await prevenir(tx, autre, 'proposed', o.numero, orderId);
  });
}

/** `POST /commandes/:id/remise/accord` — RF-3, RF-4, RF-8. */
export async function accepter(
  db: PrismaClient,
  userId: string,
  orderId: string,
  saisie: contrat.HandoverAgree,
  maintenant: Date = new Date(),
): Promise<contrat.HandoverThread> {
  return dansLeFil(db, userId, orderId, async (tx, fil, o, autre) => {
    // RF-8 — déjà convenu (double appui) : rien de plus.
    if (fil.agreedAt) return;
    // RF-4 — on accepte ce qu'on a lu, pas ce qui l'a remplacé entre-temps.
    if (
      !fil.proposedBy ||
      !fil.proposedAt ||
      !fil.agreedTime ||
      fil.proposedAt.getTime() !== new Date(saisie.proposedAt).getTime()
    ) {
      throw ERREURS.PROPOSITION_CHANGEE();
    }
    if (fil.proposedBy === userId) throw ERREURS.ACCORD_PAR_L_AUTRE();
    exigerMomentValide(fil.agreedTime, maintenant);
    await tx.handoverThread.update({ where: { id: fil.id }, data: { agreedAt: maintenant } });
    await prevenir(tx, autre, 'agreed', o.numero, orderId);
  });
}
