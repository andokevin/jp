/**
 * L'écran « Stock » d'une boutique — F1.6 (RS-1 à RS-6, D1, D2)
 *
 * Lit les variantes de la boutique de la session (nom d'article, vignette) et
 * écrit par le service du module stock — seul à toucher `stock_quantity`. Une
 * variante d'une autre boutique, archivée ou inconnue n'existe pas : 404.
 */
import { decodeCursor, stock as contrat, type Page } from '@jp/contracts';
import { Prisma, type PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { enPage } from '../../plateforme/pagination.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { ERREURS as ERREURS_STOCK, service as stock } from '../stock/index.js';
import { urlsPhoto } from './photos.js';
import { estUuid } from '../../plateforme/uuid.js';

/** Taille d'une page de l'écran et de l'historique. */
const TAILLE_PAGE = 20;

/** Ce que l'écran lit d'une variante, en SQL (D2 : tri par une expression). */
interface LigneSql {
  readonly variant_id: string;
  readonly article_id: string;
  readonly name: string;
  readonly taille: string;
  readonly couleur: string;
  readonly stock_quantity: number;
  readonly reserved_quantity: number;
  readonly alert_threshold: number;
  readonly disponible: number;
  readonly photo: string | null;
}

/** La même lecture pour la liste et pour une ligne. */
const COLONNES = Prisma.sql`
  v.id AS variant_id, a.id AS article_id, a.name, v.taille, v.couleur,
  v.stock_quantity, v.reserved_quantity, v.alert_threshold,
  (v.stock_quantity - v.reserved_quantity) AS disponible,
  (SELECT p.storage_key FROM article_photo p
    WHERE p.article_id = a.id ORDER BY p.position LIMIT 1) AS photo`;

function versLigne(stockage: Stockage, l: LigneSql): contrat.StockRow {
  return {
    variantId: l.variant_id,
    articleId: l.article_id,
    articleName: l.name,
    photo: l.photo ? urlsPhoto(stockage, l.photo).thumb : null,
    size: l.taille,
    color: l.couleur,
    stock: l.stock_quantity,
    reserved: l.reserved_quantity,
    available: l.disponible,
    threshold: l.alert_threshold,
    state: contrat.stockState(l.disponible, l.alert_threshold),
  };
}

/** RS-1 — le filtre en SQL. `low` comprend la rupture. */
function conditionFiltre(filtre: contrat.StockFilter): Prisma.Sql {
  if (filtre === 'out') return Prisma.sql`AND v.stock_quantity - v.reserved_quantity <= 0`;
  if (filtre === 'low') {
    return Prisma.sql`AND v.stock_quantity - v.reserved_quantity <= v.alert_threshold`;
  }
  return Prisma.empty;
}

/** D2 — après la dernière ligne vue : `(disponible, nom, id) > curseur`. */
function conditionCurseur(curseur: string | undefined): Prisma.Sql {
  const c = curseur ? decodeCursor(curseur) : null;
  const d = c?.['d'];
  const n = c?.['n'];
  const i = c?.['i'];
  if (typeof d !== 'number' || typeof n !== 'string' || typeof i !== 'string' || !estUuid(i)) {
    return Prisma.empty;
  }
  return Prisma.sql`AND (v.stock_quantity - v.reserved_quantity, a.name, v.id) > (${d}::int, ${n}, ${i}::uuid)`;
}

/** Une variante ACTIVE de la boutique, ou 404 — verrouillée si `verrou`. */
async function lireSql(
  db: Prisma.TransactionClient,
  shopId: string,
  variantId: string,
  verrou: boolean,
): Promise<LigneSql> {
  if (!estUuid(variantId)) throw erreurs.introuvable();
  const lignes = await db.$queryRaw<LigneSql[]>`
    SELECT ${COLONNES}
      FROM variant v JOIN article a ON a.id = v.article_id
     WHERE v.id = ${variantId}::uuid AND a.shop_id = ${shopId}::uuid
       AND a.deleted_at IS NULL AND v.archived_at IS NULL
     ${verrou ? Prisma.sql`FOR UPDATE OF v` : Prisma.empty}`;
  const l = lignes[0];
  if (!l) throw erreurs.introuvable();
  return l;
}

/** Le motif écrit dans `reference`, s'il en est un (une vente n'en a pas). */
function motifDe(reference: string | null): contrat.StockReason | null {
  return (contrat.STOCK_REASONS as readonly string[]).includes(reference ?? '')
    ? (reference as contrat.StockReason)
    : null;
}

export const stockBoutique = {
  /** RS-1 — les variantes actives, la plus basse en premier, par pages de 20. */
  async lister(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    filtre: contrat.StockFilter,
    curseur: string | undefined,
  ): Promise<Page<contrat.StockRow>> {
    const lot = await db.$queryRaw<LigneSql[]>`
      SELECT ${COLONNES}
        FROM variant v JOIN article a ON a.id = v.article_id
       WHERE a.shop_id = ${shopId}::uuid AND a.deleted_at IS NULL AND v.archived_at IS NULL
         ${conditionFiltre(filtre)}
         ${conditionCurseur(curseur)}
       ORDER BY disponible, a.name, v.id
       LIMIT ${TAILLE_PAGE + 1}`;
    const page = enPage(lot, TAILLE_PAGE, (l) => ({ d: l.disponible, n: l.name, i: l.variant_id }));
    return {
      elements: page.elements.map((l) => versLigne(stockage, l)),
      curseurSuivant: page.curseurSuivant,
    };
  },

  /**
   * RS-3, RS-4 — porte la variante à `quantity`, avec son motif. Le stock vu
   * par l'écran doit être le stock actuel, sauf si la cible est déjà atteinte
   * (un envoi rejoué après une coupure) : alors rien n'est écrit.
   */
  async corriger(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    auteurId: string,
    variantId: string,
    saisie: contrat.StockSet,
  ): Promise<contrat.StockRow> {
    const ligne = await db.$transaction(async (tx) => {
      const avant = await lireSql(tx, shopId, variantId, true);
      if (avant.stock_quantity !== saisie.quantity) {
        if (avant.stock_quantity !== saisie.expectedStock) {
          throw ERREURS_STOCK.STOCK_MODIFIE(avant.stock_quantity);
        }
        await stock.ajuster(tx, variantId, saisie.quantity, auteurId, saisie.reason);
      }
      return lireSql(tx, shopId, variantId, false);
    });
    return versLigne(stockage, ligne);
  },

  /** RS-6 — le seuil d'alerte d'une variante. Le balayage suivant en tient compte. */
  async fixerSeuil(
    db: PrismaClient,
    stockage: Stockage,
    shopId: string,
    variantId: string,
    seuil: number,
  ): Promise<contrat.StockRow> {
    const ligne = await db.$transaction(async (tx) => {
      await lireSql(tx, shopId, variantId, true);
      await tx.variant.update({ where: { id: variantId }, data: { alertThreshold: seuil } });
      return lireSql(tx, shopId, variantId, false);
    });
    return versLigne(stockage, ligne);
  },

  /**
   * RS-5 — l'historique d'une variante de la boutique, archivée comprise (son
   * passé reste vrai), du plus récent au plus ancien. Les identifiants
   * (UUID v7) suivent l'ordre d'écriture.
   */
  async mouvements(
    db: PrismaClient,
    shopId: string,
    variantId: string,
    curseur: string | undefined,
  ): Promise<Page<contrat.StockMovement>> {
    if (!estUuid(variantId)) throw erreurs.introuvable();
    const v = await db.variant.findFirst({
      where: { id: variantId, article: { shopId, deletedAt: null } },
      select: { id: true },
    });
    if (!v) throw erreurs.introuvable();
    const position = curseur ? decodeCursor(curseur) : null;
    const avant =
      typeof position?.['i'] === 'string' && estUuid(position['i']) ? position['i'] : null;
    const lot = await db.stockMovement.findMany({
      where: { variantId, ...(avant ? { id: { lt: avant } } : {}) },
      orderBy: { id: 'desc' },
      take: TAILLE_PAGE + 1,
      select: { id: true, type: true, quantityDelta: true, reference: true, createdAt: true },
    });
    const page = enPage(lot, TAILLE_PAGE, (m) => ({ i: m.id }));
    return {
      elements: page.elements.map((m) => ({
        id: m.id,
        type: m.type,
        delta: m.quantityDelta,
        reason: motifDe(m.reference),
        createdAt: m.createdAt.toISOString(),
      })),
      curseurSuivant: page.curseurSuivant,
    };
  },
};
