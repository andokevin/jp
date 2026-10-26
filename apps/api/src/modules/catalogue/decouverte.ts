/**
 * La découverte — `GET /decouverte` (F8.1 et F8.7, version pilote ; lot B)
 *
 * Contrat : `packages/contracts/src/discovery.ts`. Un article est **montré**
 * s'il est en ligne, pas supprimé, en stock (une variante vivante a du
 * disponible), et si sa boutique est vivante, non gelée et **peut encaisser**
 * (vérifiée, numéro mobile money posé — `encaissementOuvertSql`). Une boutique
 * non vérifiée garde sa vitrine (F1.11) ; elle n'est simplement pas mise en
 * avant.
 *
 * La même condition sert aux trois blocs : un article compté dans une
 * catégorie est un article qu'on trouve en l'ouvrant.
 */
import { category, discovery as contrat } from '@jp/contracts';
import { Prisma, type PrismaClient } from '../../genere/prisma/client.js';
import { enPage } from '../../plateforme/pagination.js';
import type { Stockage } from '../../plateforme/stockage.js';
import {
  encaissementOuvertSql,
  resumeBoutique,
  SELECT_RESUME_BOUTIQUE,
} from '../identite/index.js';
import { urlsPhoto } from './photos.js';
import { positionGrille, SELECT_TUILE, versTuile } from './vitrine.js';

/** `a` : l'article, `s` : sa boutique. */
const MONTRE = Prisma.sql`
      a.status = 'online' AND a.deleted_at IS NULL
  AND s.deleted_at IS NULL AND s.sales_frozen = false AND ${encaissementOuvertSql('s')}
  AND EXISTS (
        SELECT 1 FROM variant v
         WHERE v.article_id = a.id AND v.archived_at IS NULL
           AND v.stock_quantity - v.reserved_quantity > 0)`;

/** La catégorie et ses filles — `null` : aucun filtre. */
export function categoriesDe(id: string | undefined): readonly string[] | null {
  if (!id) return null;
  return [id, ...category.CATEGORIES.filter((c) => c.parentId === id).map((c) => c.id)];
}

/** La catégorie de premier niveau d'une catégorie (elle-même si elle l'est). */
function racine(id: string): category.CategoryRef | undefined {
  const c = category.CATEGORIES.find((x) => x.id === id);
  if (!c) return undefined;
  return c.parentId ? category.CATEGORIES.find((x) => x.id === c.parentId) : c;
}

async function boutiques(db: PrismaClient, stockage: Stockage): Promise<contrat.DiscoveryShop[]> {
  // La plus récemment active d'abord : une boutique qui publie remonte.
  const lot = await db.$queryRaw<{ shop_id: string; n: number }[]>`
    SELECT a.shop_id, count(*)::int AS n
      FROM article a JOIN shop s ON s.id = a.shop_id
     WHERE ${MONTRE}
     GROUP BY a.shop_id
     ORDER BY max(a.published_at) DESC, a.shop_id
     LIMIT ${contrat.DISCOVERY_SHOPS_MAX}`;
  if (lot.length === 0) return [];
  const ids = lot.map((l) => l.shop_id);
  const [lignes, apercus] = await Promise.all([
    db.shop.findMany({ where: { id: { in: ids } }, select: SELECT_RESUME_BOUTIQUE }),
    db.$queryRaw<{ shop_id: string; storage_key: string }[]>`
      SELECT x.shop_id, x.storage_key FROM (
        SELECT a.shop_id, p.storage_key,
               row_number() OVER (PARTITION BY a.shop_id ORDER BY a.published_at DESC, a.id DESC) AS rang
          FROM article a
          JOIN shop s ON s.id = a.shop_id
          JOIN LATERAL (
                SELECT ph.storage_key FROM article_photo ph
                 WHERE ph.article_id = a.id ORDER BY ph.position ASC LIMIT 1) p ON true
         WHERE a.shop_id = ANY(${ids}::uuid[]) AND ${MONTRE}
      ) x
      WHERE x.rang <= ${contrat.DISCOVERY_SHOP_COVERS_MAX}
      ORDER BY x.shop_id, x.rang`,
  ]);
  const parId = new Map(lignes.map((l) => [l.id, l]));
  return lot.flatMap((l) => {
    const s = parId.get(l.shop_id);
    if (!s) return [];
    return [
      {
        boutique: resumeBoutique(s),
        articleCount: l.n,
        covers: apercus
          .filter((a) => a.shop_id === l.shop_id)
          .map((a) => urlsPhoto(stockage, a.storage_key).thumb),
      },
    ];
  });
}

async function categories(db: PrismaClient): Promise<contrat.DiscoveryCategory[]> {
  const lot = await db.$queryRaw<{ category_id: string; n: number }[]>`
    SELECT a.category_id, count(*)::int AS n
      FROM article a JOIN shop s ON s.id = a.shop_id
     WHERE a.category_id IS NOT NULL AND ${MONTRE}
     GROUP BY a.category_id`;
  // Remontées au premier niveau : « Femme », pas « Robes » et « Hauts » à part.
  const parRacine = new Map<string, number>();
  for (const l of lot) {
    const r = racine(l.category_id);
    if (r) parRacine.set(r.id, (parRacine.get(r.id) ?? 0) + l.n);
  }
  return category.CATEGORIES.filter((c) => parRacine.has(c.id)).map((c) => ({
    id: c.id,
    fr: c.fr,
    mg: c.mg,
    articleCount: parRacine.get(c.id)!,
  }));
}

async function nouveautes(
  db: PrismaClient,
  stockage: Stockage,
  q: contrat.DiscoveryQuery,
): Promise<contrat.Discovery['nouveautes']> {
  const apres = positionGrille(q.curseur);
  const filtre = categoriesDe(q.categorie);
  const lot = await db.$queryRaw<{ id: string; p: string }[]>`
    SELECT a.id,
           to_char(a.published_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS p
      FROM article a JOIN shop s ON s.id = a.shop_id
     WHERE ${MONTRE}
       ${filtre ? Prisma.sql`AND a.category_id = ANY(${filtre}::uuid[])` : Prisma.empty}
       ${
         apres
           ? Prisma.sql`AND (a.published_at, a.id) < (${apres.p}::timestamptz, ${apres.i}::uuid)`
           : Prisma.empty
       }
     ORDER BY a.published_at DESC, a.id DESC
     LIMIT ${q.taille + 1}`;
  const page = enPage(lot, q.taille, (l) => ({ p: l.p, i: l.id }));
  const ids = page.elements.map((l) => l.id);
  const lignes = await db.article.findMany({
    where: { id: { in: ids } },
    select: { ...SELECT_TUILE, shop: { select: SELECT_RESUME_BOUTIQUE } },
  });
  const parId = new Map(lignes.map((l) => [l.id, l]));
  return {
    elements: ids.flatMap((id) => {
      const l = parId.get(id);
      return l ? [{ ...versTuile(stockage, l), boutique: resumeBoutique(l.shop) }] : [];
    }),
    curseurSuivant: page.curseurSuivant,
  };
}

/**
 * La page suivante (`curseur`) ne relit que les nouveautés : les boutiques et
 * les catégories ne changent pas d'une page à l'autre, l'écran les garde.
 */
export async function decouvrir(
  db: PrismaClient,
  stockage: Stockage,
  q: contrat.DiscoveryQuery,
): Promise<contrat.Discovery> {
  if (q.curseur) {
    return { boutiques: [], categories: [], nouveautes: await nouveautes(db, stockage, q) };
  }
  const [b, c, n] = await Promise.all([
    boutiques(db, stockage),
    categories(db),
    nouveautes(db, stockage, q),
  ]);
  return { boutiques: b, categories: c, nouveautes: n };
}
