/**
 * Commande — le bordereau de préparation (F5.1)
 *
 * Spec : docs/specs/F5.1-bordereau.md. Une projection, aucune table : la
 * commande, ses lignes, l'adresse de livraison, le contact du destinataire et
 * le point de remise convenu (F5.11).
 * **L'adresse complète n'apparaît qu'ici** (R-L8, RB8), pour la seule boutique
 * de la commande, et seulement tant qu'il y a quelque chose à livrer.
 */
import type { order as contrat } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { estUuid } from '../../plateforme/uuid.js';
import { service as catalogue } from '../catalogue/index.js';

/** RBo-2 — une commande payée et pas annulée : il y a un colis à faire. */
const A_LIVRER = [
  'paid',
  'awaiting_threshold',
  'preparing',
  'shipped',
  'delivered',
  'confirmed',
] as const satisfies readonly contrat.OrderStatus[];

const MOYENS: readonly string[] = ['coursier', 'transporteur', 'main_propre'];

/** `GET /boutique/commandes/:id/bordereau` — RBo-1 à RBo-4. */
export async function lireBordereau(
  db: PrismaClient,
  userId: string,
  orderId: string,
): Promise<contrat.PackingSlip> {
  if (!estUuid(orderId)) throw erreurs.introuvable();
  const { id: shopId } = await catalogue.boutique.exiger(db, userId);
  const o = await db.salesOrder.findFirst({
    where: { id: orderId, lignes: { some: { shopId } }, status: { in: [...A_LIVRER] } },
    select: {
      id: true,
      numero: true,
      status: true,
      buyerNote: true,
      buyer: { select: { firstName: true, phone: true, phoneVerifiedAt: true } },
      adresse: {
        select: { libelle: true, quartier: true, reperes: true, telephoneDestinataire: true },
      },
      expedition: { select: { declaredMethod: true } },
      filRemise: { select: { agreedLocation: true, agreedTime: true, agreedAt: true } },
      lignes: {
        orderBy: { createdAt: 'asc' },
        select: {
          quantity: true,
          variant: { select: { taille: true, couleur: true, article: { select: { name: true } } } },
        },
      },
    },
  });
  if (!o) throw erreurs.introuvable();

  // RBo-3 — le numéro du destinataire d'abord (un foyer partage un numéro),
  // sinon celui du compte ; vérifié seulement s'il est celui que le SMS a vérifié.
  const telephone = o.adresse?.telephoneDestinataire ?? o.buyer.phone ?? null;
  const verifie =
    telephone !== null && telephone === o.buyer.phone && o.buyer.phoneVerifiedAt !== null;
  const moyen = o.expedition?.declaredMethod ?? null;
  const remise = o.filRemise;

  return {
    orderId: o.id,
    number: o.numero,
    status: o.status,
    recipient: { firstName: o.buyer.firstName, phone: telephone, phoneVerified: verifie },
    address: o.adresse
      ? { label: o.adresse.libelle, neighborhood: o.adresse.quartier, landmarks: o.adresse.reperes }
      : null,
    lines: o.lignes.map((l) => ({
      name: l.variant.article.name,
      size: l.variant.taille,
      color: l.variant.couleur,
      quantity: l.quantity,
    })),
    pieces: o.lignes.reduce((n, l) => n + l.quantity, 0),
    buyerNote: o.buyerNote,
    shippingMethod: moyen && MOYENS.includes(moyen) ? (moyen as contrat.ShippingMethod) : null,
    // F5.11 (RF-7) — seulement convenu : une proposition n'est pas un rendez-vous.
    handover:
      remise?.agreedAt && remise.agreedLocation && remise.agreedTime
        ? { location: remise.agreedLocation, time: remise.agreedTime.toISOString() }
        : null,
  };
}
