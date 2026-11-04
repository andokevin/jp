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
import { depuisCurseur, enPage } from '../../plateforme/pagination.js';
import { estUuid } from '../../plateforme/uuid.js';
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

/**
 * V2-1 — les filtres, ajoutés à `MONTRE` : catégorie (et ses filles), texte
 * (chaque mot au début d'un mot de l'article), tailles disponibles, budget,
 * état. Les mots ne contiennent que `[a-z0-9]` (`motsRecherche`) : la syntaxe
 * de `to_tsquery` ne peut pas être détournée.
 */
function filtres(q: contrat.DiscoveryQuery): Prisma.Sql {
  const parts: Prisma.Sql[] = [];
  const cats = categoriesDe(q.categorie);
  if (cats) parts.push(Prisma.sql`a.category_id = ANY(${cats}::uuid[])`);
  const mots = q.q ? contrat.motsRecherche(q.q) : [];
  if (mots.length > 0) {
    const requete = mots.map((m) => `${m}:*`).join(' & ');
    parts.push(Prisma.sql`a.search_vector @@ to_tsquery('simple', ${requete})`);
  }
  if (q.tailles?.length) {
    parts.push(Prisma.sql`EXISTS (
      SELECT 1 FROM variant vt
       WHERE vt.article_id = a.id AND vt.archived_at IS NULL
         AND vt.stock_quantity - vt.reserved_quantity > 0
         AND vt.taille = ANY(${q.tailles}::text[]))`);
  }
  if (q.prixMin !== undefined) parts.push(Prisma.sql`a.price_ariary >= ${q.prixMin}`);
  if (q.prixMax !== undefined) parts.push(Prisma.sql`a.price_ariary <= ${q.prixMax}`);
  if (q.etats?.length) {
    parts.push(Prisma.sql`a.clothing_condition::text = ANY(${q.etats}::text[])`);
  }
  return parts.length > 0 ? Prisma.sql`AND ${Prisma.join(parts, ' AND ')}` : Prisma.empty;
}

/** Le curseur d'un tri par prix : `{ x: prix, i: id }` ; forgé ou d'un autre tri : `null`. */
function positionPrix(curseur: string | undefined): { x: number; i: string } | null {
  const c = depuisCurseur(curseur);
  const x = c?.['x'];
  const i = c?.['i'];
  if (typeof x !== 'number' || !Number.isInteger(x) || x < 0) return null;
  if (typeof i !== 'string' || !estUuid(i)) return null;
  return { x, i };
}

/** L'ordre et la reprise après le curseur, selon le tri — l'ordre de l'index sert la requête. */
function ordre(q: contrat.DiscoveryQuery): { apres: Prisma.Sql; par: Prisma.Sql } {
  if (q.tri === 'recent') {
    const p = positionGrille(q.curseur);
    return {
      apres: p
        ? Prisma.sql`AND (a.published_at, a.id) < (${p.p}::timestamptz, ${p.i}::uuid)`
        : Prisma.empty,
      par: Prisma.sql`a.published_at DESC, a.id DESC`,
    };
  }
  const p = positionPrix(q.curseur);
  const monte = q.tri === 'prix_croissant';
  return {
    apres: p
      ? monte
        ? Prisma.sql`AND (a.price_ariary, a.id) > (${p.x}, ${p.i}::uuid)`
        : Prisma.sql`AND (a.price_ariary, a.id) < (${p.x}, ${p.i}::uuid)`
      : Prisma.empty,
    par: monte
      ? Prisma.sql`a.price_ariary ASC, a.id ASC`
      : Prisma.sql`a.price_ariary DESC, a.id DESC`,
  };
}

async function nouveautes(
  db: PrismaClient,
  stockage: Stockage,
  q: contrat.DiscoveryQuery,
): Promise<contrat.Discovery['nouveautes']> {
  const { apres, par } = ordre(q);
  const lot = await db.$queryRaw<{ id: string; p: string; x: number }[]>`
    SELECT a.id, a.price_ariary AS x,
           to_char(a.published_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS p
      FROM article a JOIN shop s ON s.id = a.shop_id
     WHERE ${MONTRE} ${filtres(q)} ${apres}
     ORDER BY ${par}
     LIMIT ${q.taille + 1}`;
  const page = enPage(lot, q.taille, (l) =>
    q.tri === 'recent' ? { p: l.p, i: l.id } : { x: l.x, i: l.id },
  );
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

/** Le rang d'une taille : lettres dans l'ordre du vêtement, puis pointures, puis le reste. */
const LETTRES = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
export function rangTaille(t: string): number {
  const i = LETTRES.indexOf(t.toUpperCase());
  if (i >= 0) return i;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? 100 + n : 1000;
}

/** V2-1 — les tailles proposées par la feuille « Filtres » : celles qu'on trouve vraiment. */
async function tailles(db: PrismaClient): Promise<string[]> {
  const lot = await db.$queryRaw<{ taille: string }[]>`
    SELECT DISTINCT v.taille
      FROM variant v
      JOIN article a ON a.id = v.article_id
      JOIN shop s ON s.id = a.shop_id
     WHERE ${MONTRE} AND v.archived_at IS NULL
       AND v.stock_quantity - v.reserved_quantity > 0
       AND v.taille <> 'taille_unique'
     LIMIT 60`;
  return lot
    .map((l) => l.taille)
    .sort((x, y) => rangTaille(x) - rangTaille(y) || x.localeCompare(y))
    .slice(0, 30);
}

async function compter(db: PrismaClient, q: contrat.DiscoveryQuery): Promise<number> {
  const [r] = await db.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n
      FROM article a JOIN shop s ON s.id = a.shop_id
     WHERE ${MONTRE} ${filtres(q)}`;
  return r?.n ?? 0;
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
    return {
      boutiques: [],
      categories: [],
      nouveautes: await nouveautes(db, stockage, q),
      sizes: [],
      count: null,
    };
  }
  const [b, c, n, t, nombre] = await Promise.all([
    boutiques(db, stockage),
    categories(db),
    nouveautes(db, stockage, q),
    tailles(db),
    contrat.estFiltree(q) ? compter(db, q) : Promise.resolve(null),
  ]);
  return { boutiques: b, categories: c, nouveautes: n, sizes: t, count: nombre };
}
