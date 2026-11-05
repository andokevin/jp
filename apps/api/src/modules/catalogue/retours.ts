/**
 * V2-7 — « Prévenez-moi quand ça revient » (F7.4)
 *
 * Une ligne `stock_alert` par (variante, acheteuse) : la clé composite rend
 * un double appui inoffensif. On ne la demande que sur une variante épuisée
 * — disponible, on la prend tout de suite.
 *
 * Le balayage (`prevenir`, chaque minute) sert les demandes **dans l'ordre
 * d'arrivée** et **en proportion** : pour chaque variante revenue, il
 * prévient au plus `disponible − prévenues des 30 dernières minutes`
 * personnes. Les prévenues ont la fenêtre pour réserver ; s'il reste des
 * pièces après, les suivantes le sont à leur tour. Chaque variante dans sa
 * transaction, la variante verrouillée et les places recalculées sous le
 * verrou : deux balayages simultanés ne préviennent jamais deux fois.
 */
import { article, restock as contrat } from '@jp/contracts';
import { translate, type Language } from '@jp/i18n';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { estUuid } from '../../plateforme/uuid.js';
import { service as notification } from '../notification/index.js';
import { ERREURS } from './erreurs.js';
import { urlsPhoto } from './photos.js';

/** La variante visible (article en ligne ou masqué, boutique vivante) et son disponible, ou 404. */
async function variante(db: PrismaClient, variantId: string) {
  if (!estUuid(variantId)) throw erreurs.introuvable();
  const v = await db.variant.findFirst({
    where: {
      id: variantId,
      archivedAt: null,
      article: { deletedAt: null, status: { in: ['online', 'hidden'] }, shop: { deletedAt: null } },
    },
    select: { id: true, stockQuantity: true, reservedQuantity: true },
  });
  if (!v) throw erreurs.introuvable();
  return { id: v.id, disponible: Math.max(0, v.stockQuantity - v.reservedQuantity) };
}

async function etatDe(
  db: PrismaClient,
  userId: string,
  variantId: string,
): Promise<contrat.RestockAlertState> {
  const a = await db.stockAlert.findUnique({
    where: { variantId_userId: { variantId, userId } },
    select: { createdAt: true, notifiedAt: true },
  });
  if (!a) return { active: false, position: null, notified: false };
  if (a.notifiedAt) return { active: true, position: null, notified: true };
  const avant = await db.stockAlert.count({
    where: { variantId, notifiedAt: null, createdAt: { lt: a.createdAt } },
  });
  return { active: true, position: avant + 1, notified: false };
}

export const retours = {
  /** `GET /variantes/:id/alerte` — l'état de la lectrice. */
  async etat(db: PrismaClient, userId: string, variantId: string) {
    await variante(db, variantId);
    return etatDe(db, userId, variantId);
  },

  /**
   * `PUT /variantes/:id/alerte` — demander. Sur une variante disponible :
   * 409. Une alerte déjà servie se réarme EN FIN de liste (la place
   * d'origine a été donnée).
   */
  async demander(db: PrismaClient, userId: string, variantId: string, maintenant = new Date()) {
    const v = await variante(db, variantId);
    if (v.disponible > 0) throw ERREURS.ALERTE_INUTILE();
    await db.$executeRaw`
      INSERT INTO stock_alert (variant_id, user_id, created_at)
      VALUES (${variantId}::uuid, ${userId}::uuid, ${maintenant})
      ON CONFLICT (variant_id, user_id) DO UPDATE
        SET notified_at = NULL, created_at = ${maintenant}
        WHERE stock_alert.notified_at IS NOT NULL`;
    return etatDe(db, userId, variantId);
  },

  /** `DELETE /variantes/:id/alerte` — ne plus être prévenue. Rejouer ne change rien. */
  async annuler(db: PrismaClient, userId: string, variantId: string) {
    if (!estUuid(variantId)) throw erreurs.introuvable();
    await db.stockAlert.deleteMany({ where: { variantId, userId } });
    return { active: false, position: null, notified: false } satisfies contrat.RestockAlertState;
  },

  /** `GET /moi/alertes` — les alertes de la lectrice, les plus récentes d'abord. */
  async lister(
    db: PrismaClient,
    stockage: Stockage,
    userId: string,
  ): Promise<contrat.RestockAlertList> {
    const lignes = await db.stockAlert.findMany({
      where: { userId, variant: { article: { deletedAt: null } } },
      orderBy: { createdAt: 'desc' },
      take: contrat.ALERTES_MAX,
      select: {
        createdAt: true,
        notifiedAt: true,
        variant: {
          select: {
            id: true,
            taille: true,
            couleur: true,
            stockQuantity: true,
            reservedQuantity: true,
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
    });
    return {
      elements: lignes.map((l) => {
        const photo = l.variant.article.photos[0];
        return {
          variantId: l.variant.id,
          article: {
            id: l.variant.article.id,
            name: l.variant.article.name,
            thumb: photo ? urlsPhoto(stockage, photo.storageKey).thumb : null,
          },
          size: l.variant.taille,
          color: l.variant.couleur,
          createdAt: l.createdAt.toISOString(),
          notifiedAt: l.notifiedAt?.toISOString() ?? null,
          available: Math.max(0, l.variant.stockQuantity - l.variant.reservedQuantity),
        };
      }),
    };
  },

  /**
   * Le balayage (travailleur, chaque minute). Rend le nombre de personnes
   * prévenues. Seules les variantes d'un article EN LIGNE sont servies : un
   * article masqué ou en brouillon ne s'achète pas.
   */
  async prevenir(db: PrismaClient, maintenant: Date = new Date()): Promise<number> {
    const fenetre = new Date(maintenant.getTime() - contrat.FENETRE_RETOUR_MIN * 60_000);
    const candidates = await db.$queryRaw<{ id: string; places: number }[]>`
      SELECT v.id,
             (v.stock_quantity - v.reserved_quantity
               - (SELECT count(*) FROM stock_alert r
                   WHERE r.variant_id = v.id AND r.notified_at > ${fenetre}))::int AS places
        FROM variant v
        JOIN article a ON a.id = v.article_id
       WHERE v.archived_at IS NULL
         AND a.status = 'online' AND a.deleted_at IS NULL
         AND v.stock_quantity - v.reserved_quantity > 0
         AND EXISTS (SELECT 1 FROM stock_alert s WHERE s.variant_id = v.id AND s.notified_at IS NULL)`;
    let total = 0;
    for (const c of candidates) {
      if (c.places <= 0) continue;
      total += await db.$transaction(async (tx) => {
        // La variante verrouillée, puis les places RECALCULÉES sous le verrou :
        // un second balayage attend ici et voit les prévenues du premier.
        const [sous] = await tx.$queryRaw<{ places: number }[]>`
          SELECT (v.stock_quantity - v.reserved_quantity
                   - (SELECT count(*) FROM stock_alert r
                       WHERE r.variant_id = v.id AND r.notified_at > ${fenetre}))::int AS places
            FROM variant v WHERE v.id = ${c.id}::uuid FOR UPDATE`;
        const places = sous?.places ?? 0;
        if (places <= 0) return 0;
        const servies = await tx.$queryRaw<{ user_id: string }[]>`
          SELECT user_id FROM stock_alert
           WHERE variant_id = ${c.id}::uuid AND notified_at IS NULL
           ORDER BY created_at, user_id
           LIMIT ${places}`;
        if (servies.length === 0) return 0;
        const v = await tx.variant.findUniqueOrThrow({
          where: { id: c.id },
          select: { taille: true, couleur: true, article: { select: { id: true, name: true } } },
        });
        const libelle = article.libelleVariante(v.taille, v.couleur);
        for (const s of servies) {
          await tx.stockAlert.update({
            where: { variantId_userId: { variantId: c.id, userId: s.user_id } },
            data: { notifiedAt: maintenant },
          });
          const u = await tx.user.findUnique({
            where: { id: s.user_id },
            select: { language: true },
          });
          const langue = (u?.language ?? 'mg') as Language;
          await notification.notifier(tx, {
            destinataireId: s.user_id,
            type: 'stock.retour',
            titre: translate('notification.restock.title', langue, { article: v.article.name }),
            corps: translate('notification.restock.body', langue, { variant: libelle }),
            donnees: { articleId: v.article.id, variantId: c.id },
          });
        }
        return servies.length;
      });
    }
    return total;
  },
};
