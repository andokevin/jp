/**
 * Commande — la livraison, déclarée par la boutique, confirmée par l'acheteuse (F5.2)
 *
 * Spec : docs/specs/F5.2-statuts-livraison.md. **JP n'opère aucune
 * logistique** (`DP-04`) : la boutique déclare chaque étape, l'acheteuse
 * confirme la réception. Chaque étape est une ligne de `shipment_event`
 * (ajout seul), horodatée et attribuée — la frise que les deux côtés voient.
 *
 * ⚠ « Expédiée » est une déclaration que personne ne vérifie (R-L9).
 *
 * Ordre d'exécution, dans une transaction (le verrou de `verrou.ts`) :
 *   `avancerParBoutique` : commande visible de la boutique ; l'étape demandée
 *     est la suivante de son statut (RL-1) — sinon refus, sauf si elle est
 *     déjà atteinte (rejeu : rendue telle quelle) ; l'expédition créée à
 *     « En préparation », mise à jour ensuite ; la commande avancée par la
 *     machine ; l'étape écrite ; l'acheteuse prévenue.
 *   `confirmerReception` : commande de l'acheteuse, expédiée ou livrée ;
 *     expédiée → « Livrée » puis « Confirmée », deux étapes écrites à son nom
 *     (RL-3) ; la boutique prévenue.
 */
import { order as contrat } from '@jp/contracts';
import { translate, type Language, type MessageKey } from '@jp/i18n';
import type { Prisma, PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { estUuid } from '../../plateforme/uuid.js';
import { service as catalogue } from '../catalogue/index.js';
import { SELECT_COMMANDE, vue } from './commandes.js';
import { ERREURS } from './erreurs.js';
import { changerStatut } from './machine.js';
import { filtreAcheteuse, filtreBoutique, verrouiller, VISIBLES_BOUTIQUE } from './verrou.js';

const OPTIONS_TX = { maxWait: 10_000, timeout: 15_000 } as const;

type Etape = 'preparing' | 'shipped' | 'delivered' | 'confirmed';

/** L'ordre des statuts que la livraison traverse : sert à reconnaître un rejeu. */
const RANG: Partial<Record<contrat.OrderStatus, number>> = {
  paid: 0,
  preparing: 1,
  shipped: 2,
  delivered: 3,
  confirmed: 4,
};

async function prevenir(
  tx: Prisma.TransactionClient,
  destinataire: string,
  etape: Etape,
  numero: string,
  orderId: string,
): Promise<void> {
  const u = await tx.user.findUnique({ where: { id: destinataire }, select: { language: true } });
  const langue = (u?.language ?? 'mg') as Language;
  const cle = `notification.order_${etape}`;
  await tx.notification.create({
    data: {
      recipientId: destinataire,
      type: `commande.${etape}`,
      channel: 'in_app',
      title: translate(`${cle}.title` as MessageKey, langue),
      body: translate(`${cle}.body` as MessageKey, langue, { number: numero }),
      data: { orderId },
    },
  });
}

/** Une étape : l'expédition à jour, la commande avancée, la trace écrite. */
async function franchir(
  tx: Prisma.TransactionClient,
  orderId: string,
  de: contrat.OrderStatus,
  vers: Etape,
  auteurId: string,
  maintenant: Date,
  moyen?: contrat.ShippingMethod,
): Promise<void> {
  if (vers === 'preparing') {
    const [l] = await tx.$queryRaw<{ shop_id: string }[]>`
      SELECT shop_id FROM order_line WHERE order_id = ${orderId}::uuid LIMIT 1`;
    if (!l) throw new Error(`commande sans ligne : ${orderId}`);
    await tx.shipment.create({
      data: { orderId, shopId: l.shop_id, status: 'preparing' },
    });
  } else {
    await tx.shipment.update({
      where: { orderId },
      data: { status: vers, ...(moyen ? { declaredMethod: moyen } : {}) },
    });
  }
  const { id: shipmentId } = await tx.shipment.findUniqueOrThrow({
    where: { orderId },
    select: { id: true },
  });
  await changerStatut(tx, orderId, de, vers);
  await tx.shipmentEvent.create({
    data: { shipmentId, status: vers, authorId: auteurId, occurredAt: maintenant },
  });
}

async function relire(db: PrismaClient, stockage: Stockage, orderId: string) {
  const lue = await db.salesOrder.findUniqueOrThrow({
    where: { id: orderId },
    select: SELECT_COMMANDE,
  });
  return vue(stockage, lue);
}

/** `POST /boutique/commandes/:id/statut` — RL-1, RL-2, RL-4. */
export async function avancerParBoutique(
  db: PrismaClient,
  stockage: Stockage,
  userId: string,
  orderId: string,
  saisie: contrat.ShopOrderAdvance,
  maintenant: Date = new Date(),
): Promise<contrat.Order> {
  if (!estUuid(orderId)) throw erreurs.introuvable();
  const { id: shopId } = await catalogue.boutique.exiger(db, userId);
  await db.$transaction(async (tx) => {
    const o = await verrouiller(tx, orderId, filtreBoutique(shopId));
    if (!o || !(VISIBLES_BOUTIQUE as readonly string[]).includes(o.status)) {
      throw erreurs.introuvable();
    }
    // RL-4 — rejouée (double appui) : l'étape est déjà atteinte, rien de plus.
    const rangActuel = RANG[o.status];
    if (rangActuel !== undefined && rangActuel >= (RANG[saisie.status] ?? 99)) return;
    if (contrat.SUIVANT_BOUTIQUE[o.status] !== saisie.status) {
      throw ERREURS.TRANSITION_INTERDITE(o.status, saisie.status);
    }
    await franchir(tx, orderId, o.status, saisie.status, userId, maintenant, saisie.method);
    await prevenir(tx, o.buyer_id, saisie.status, o.numero, orderId);
  }, OPTIONS_TX);
  return relire(db, stockage, orderId);
}

/** `POST /commandes/:id/recue` — RL-3 : l'acheteuse a son colis. */
export async function confirmerReception(
  db: PrismaClient,
  stockage: Stockage,
  userId: string,
  orderId: string,
  maintenant: Date = new Date(),
): Promise<contrat.Order> {
  if (!estUuid(orderId)) throw erreurs.introuvable();
  await db.$transaction(async (tx) => {
    const o = await verrouiller(tx, orderId, filtreAcheteuse(userId));
    if (!o) throw erreurs.introuvable();
    if (o.status === 'confirmed') return;
    if (!contrat.peutConfirmerReception(o.status)) {
      throw ERREURS.TRANSITION_INTERDITE(o.status, 'confirmed');
    }
    if (o.status === 'shipped') {
      await franchir(tx, orderId, 'shipped', 'delivered', userId, maintenant);
    }
    await franchir(tx, orderId, 'delivered', 'confirmed', userId, maintenant);
    await prevenir(tx, o.shop_user_id, 'confirmed', o.numero, orderId);
  }, OPTIONS_TX);
  return relire(db, stockage, orderId);
}
