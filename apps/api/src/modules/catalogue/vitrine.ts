/**
 * Catalogue — la vitrine publique (F1.11, RV-1 à RV-8)
 *
 * Spec : docs/specs/F1.11-vitrine.md. **Lecture seule, sans compte.** Chaque
 * projection écrit ses champs un à un : rien de privé ne sort par un
 * `select` trop large (le réservé, le statut de vérification, le msisdn).
 */
import { article, shipping, storefront as contrat, type Page } from '@jp/contracts';
import { Prisma, type PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { depuisCurseur, enPage } from '../../plateforme/pagination.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { encaissementOuvert, resumeBoutique, SELECT_RESUME_BOUTIQUE } from '../identite/index.js';
import { service as fidelite } from '../fidelite/index.js';
import { mesuresDe } from './articles.js';
import { ERREURS } from './erreurs.js';
import { urlsPhoto } from './photos.js';
import { promoDe } from './promotions.js';
import { estUuid } from '../../plateforme/uuid.js';

/**
 * Une URL affichable : `https` seulement (une valeur saisie ne devient pas
 * `javascript:`), et bien formée — revue : le client la valide (`z.url()`),
 * une URL mal formée ferait échouer tout l'écran.
 */
const https = (u: string | null) =>
  u && u.startsWith('https://') && contrat.StorefrontLiveSchema.shape.posterUrl.safeParse(u).success
    ? u
    : null;

// ── La boutique (RV-2, RV-3) ────────────────────────────────────────────────

const SELECT_ENTETE = {
  ...SELECT_RESUME_BOUTIQUE,
  description: true,
  createdAt: true,
  salesFrozen: true,
  followersCount: true,
  averageShippingDelay: true,
  shippingDelaySample: true,
  declaredShippingDays: true,
  score: { select: { score: true, honoredSalesCount: true } },
} as const satisfies Prisma.ShopSelect;

type LigneEntete = Prisma.ShopGetPayload<{ select: typeof SELECT_ENTETE }>;

async function trouver<S extends Prisma.ShopSelect>(
  db: PrismaClient,
  ref: string,
  select: S,
): Promise<Prisma.ShopGetPayload<{ select: S }>> {
  // RV-3 — un uuid est un identifiant ; tout le reste, un slug. La base
  // refuse un slug en forme d'uuid (`shop_slug_pas_uuid`) : pas d'ambiguïté.
  const ou = estUuid(ref) ? { id: ref.toLowerCase() } : { slug: ref };
  const s = await db.shop.findFirst({ where: { ...ou, deletedAt: null }, select });
  if (!s) throw erreurs.introuvable();
  return s;
}

/** RV-2, RV-3 — la boutique vivante désignée par son identifiant ou son slug ; 404 sinon. */
export async function resoudre(db: PrismaClient, ref: string): Promise<{ readonly id: string }> {
  return trouver(db, ref, { id: true });
}

async function entete(
  db: PrismaClient,
  s: LigneEntete,
  maintenant: Date = new Date(),
): Promise<contrat.StorefrontHeader> {
  const [notes, enCours, prochain] = await Promise.all([
    db.review.aggregate({
      where: { shopId: s.id },
      _avg: { note: true },
      _count: { _all: true },
    }),
    // F1.19 (RC-1) — un direct en cours (ou en pause : il reprend). Revue :
    // commencé depuis moins de 12 h — un direct jamais clôturé (application
    // de la vendeuse tombée) ne reste pas « en direct » pour toujours.
    db.liveStream.findFirst({
      where: {
        shopId: s.id,
        status: { in: ['ongoing', 'paused'] },
        OR: [
          { startedAt: { gte: new Date(maintenant.getTime() - DIRECT_MAX_MS) } },
          {
            startedAt: null,
            scheduledStartAt: { gte: new Date(maintenant.getTime() - DIRECT_MAX_MS) },
          },
        ],
      },
      orderBy: { scheduledStartAt: 'desc' },
      select: { id: true, title: true },
    }),
    // RC-2 — le prochain prévu, retard toléré comme l'onglet Directs.
    db.liveStream.findFirst({
      where: {
        shopId: s.id,
        status: 'scheduled',
        scheduledStartAt: { gte: new Date(maintenant.getTime() - RETARD_TOLERE_MS) },
      },
      orderBy: { scheduledStartAt: 'asc' },
      select: { id: true, title: true, scheduledStartAt: true },
    }),
  ]);
  const ventes = s.score?.honoredSalesCount ?? 0;
  const moyenne = notes._avg.note;
  return {
    boutique: resumeBoutique(s),
    description: s.description,
    createdAt: s.createdAt.toISOString(),
    salesOpen: !s.salesFrozen,
    // RV-7 — sans vente honorée, pas de score : « Nouvelle boutique ».
    trustScore: ventes > 0 && s.score ? Number(s.score.score) : null,
    salesCount: ventes,
    rating: {
      average: moyenne === null ? null : Math.round(moyenne * 10) / 10,
      count: notes._count._all,
    },
    followersCount: s.followersCount,
    averageShippingDelayH: s.averageShippingDelay,
    shippingDelay: shipping.delaiAnnonce(s),
    live: {
      now: enCours,
      next: prochain
        ? {
            id: prochain.id,
            title: prochain.title,
            scheduledStartAt: prochain.scheduledStartAt.toISOString(),
          }
        : null,
    },
  };
}

// ── La grille (RV-4, D2) ────────────────────────────────────────────────────

/**
 * D2 — la date du curseur, écrite par la base en UTC à la microseconde :
 * `2026-09-30T08:12:45.123456Z`. Relue `::timestamptz`, exacte.
 */
const DATE_CURSEUR = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
/** Aucun article n'a été publié avant JP. */
const ANNEE_MIN_MS = Date.UTC(2020, 0, 1);

/** Le curseur (date de publication, identifiant) — forgé ou illisible : `null`, la première page. */
export function positionGrille(curseur: string | undefined): { p: string; i: string } | null {
  const c = depuisCurseur(curseur);
  const p = c?.['p'];
  const i = c?.['i'];
  if (typeof p !== 'string' || typeof i !== 'string') return null;
  // Forgé : la première page, jamais une 500. Revue — V8 accepte le 31
  // février (il le glisse au 3 mars), Postgres le refuse : on exige
  // l'aller-retour exact, et une année plausible (0000 est refusée aussi).
  if (!DATE_CURSEUR.test(p) || !estUuid(i)) return null;
  const ms = Date.parse(`${p.slice(0, 23)}Z`);
  if (
    Number.isNaN(ms) ||
    ms < ANNEE_MIN_MS ||
    new Date(ms).toISOString().slice(0, 23) !== p.slice(0, 23)
  ) {
    return null;
  }
  return { p, i };
}

/** Ce qu'une vignette lit d'un article — la vitrine et la découverte (lot B). */
export const SELECT_TUILE = {
  id: true,
  shopId: true,
  name: true,
  priceAriary: true,
  // V2-2 (F1.9) — le prix barré et la fin d'une promotion.
  originalPriceAriary: true,
  promoEndsAt: true,
  hasMeasurements: true,
  photos: { select: { id: true, storageKey: true }, orderBy: { position: 'asc' }, take: 1 },
  variantes: {
    where: { archivedAt: null },
    select: { stockQuantity: true, reservedQuantity: true },
  },
} as const satisfies Prisma.ArticleSelect;

export function versTuile(
  stockage: Stockage,
  l: Prisma.ArticleGetPayload<{ select: typeof SELECT_TUILE }>,
): contrat.StorefrontTile {
  const photo = l.photos[0];
  const urls = photo ? urlsPhoto(stockage, photo.storageKey) : null;
  return {
    id: l.id,
    name: l.name,
    priceAriary: l.priceAriary,
    // RV-8 — jamais `detail` dans une vignette.
    cover: urls ? { thumb: urls.thumb, list: urls.list } : null,
    soldOut: l.variantes.reduce((s, v) => s + v.stockQuantity - v.reservedQuantity, 0) <= 0,
    measured: l.hasMeasurements,
    promo: promoDe(l),
  };
}

async function grille(
  db: PrismaClient,
  stockage: Stockage,
  shopId: string,
  curseur: string | undefined,
  taille: number,
): Promise<contrat.Storefront['articles']> {
  const apres = positionGrille(curseur);
  // L'ordre de l'index partiel `article_vitrine_idx` : il sert la requête
  // sans trier. La comparaison de tuples reprend exactement après le dernier.
  const lot = await db.$queryRaw<{ id: string; p: string }[]>`
    SELECT a.id,
           to_char(a.published_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS p
      FROM article a
     WHERE a.shop_id = ${shopId}::uuid AND a.status = 'online' AND a.deleted_at IS NULL
       ${
         // Revue — la borne écrite seulement quand il y en a une : avec un
         // `OR` sur un paramètre, un plan générique (requête préparée)
         // n'utiliserait plus le tuple comme borne de l'index.
         apres
           ? Prisma.sql`AND (a.published_at, a.id) < (${apres.p}::timestamptz, ${apres.i}::uuid)`
           : Prisma.empty
       }
     ORDER BY a.published_at DESC, a.id DESC
     LIMIT ${taille + 1}`;
  const page = enPage(lot, taille, (l) => ({ p: l.p, i: l.id }));
  const ids = page.elements.map((l) => l.id);
  const lignes = await db.article.findMany({
    where: { id: { in: ids } },
    select: SELECT_TUILE,
  });
  const parId = new Map(lignes.map((l) => [l.id, l]));
  return {
    elements: ids.flatMap((id) => {
      const l = parId.get(id);
      return l ? [versTuile(stockage, l)] : [];
    }),
    curseurSuivant: page.curseurSuivant,
  };
}

/** D1 — l'en-tête et la première page d'articles. */
export async function lire(
  db: PrismaClient,
  stockage: Stockage,
  ref: string,
  taille: number,
  maintenant: Date = new Date(),
): Promise<contrat.Storefront> {
  const s = await trouver(db, ref, SELECT_ENTETE);
  const [header, premiere, promotions] = await Promise.all([
    entete(db, s, maintenant),
    grille(db, stockage, s.id, undefined, taille),
    promotionsEnCours(db, s.id, maintenant),
  ]);
  return { header, articles: premiere, promotions };
}

/**
 * V2-10 (F7.22) — les promotions boutique en cours, annoncées en tête de
 * vitrine (« −20 % jusqu'au 12 décembre », « Livraison offerte dès … »).
 * Lues ici : le module promotion dépend du catalogue, pas l'inverse.
 */
async function promotionsEnCours(
  db: PrismaClient,
  shopId: string,
  maintenant: Date,
): Promise<contrat.Storefront['promotions']> {
  const lignes = await db.promotion.findMany({
    where: {
      shopId,
      status: 'active',
      // Les offres réservées (palier, code) ne s'annoncent pas ici : voir « mon palier ».
      audience: 'everyone',
      startsAt: { lte: maintenant },
      endsAt: { gt: maintenant },
    },
    orderBy: { endsAt: 'asc' },
    select: { type: true, value: true, minOrderAriary: true, scope: true, endsAt: true },
  });
  return lignes.map((p) => ({ ...p, endsAt: p.endsAt.toISOString() }));
}

/** RV-4, D2 — la grille : en ligne seulement, par date de publication. */
export async function articles(
  db: PrismaClient,
  stockage: Stockage,
  ref: string,
  curseur: string | undefined,
  taille: number,
): Promise<Page<contrat.StorefrontTile>> {
  const { id } = await resoudre(db, ref);
  return grille(db, stockage, id, curseur, taille);
}

// ── Les avis (RV-7, D5) ─────────────────────────────────────────────────────

/** D5 — « Hanta R. » : le prénom et l'initiale du nom ; rien sans prénom. */
export function nomAuteur(prenom: string | null, nom: string | null): string | null {
  const p = prenom?.trim();
  if (!p) return null;
  const initiale = nom?.trim().charAt(0).toUpperCase();
  return initiale ? `${p} ${initiale}.` : p;
}

const idApres = (curseur: string | undefined) => {
  const i = depuisCurseur(curseur)?.['i'];
  return typeof i === 'string' && estUuid(i) ? i : null;
};

/** Les plus récents d'abord ; curseur sur l'identifiant (uuid v7, trié comme sa date). */
export async function avis(
  db: PrismaClient,
  ref: string,
  curseur: string | undefined,
  taille: number,
): Promise<Page<contrat.StorefrontReview>> {
  const { id: shopId } = await resoudre(db, ref);
  const apres = idApres(curseur);
  const lot = await db.review.findMany({
    where: { shopId, ...(apres ? { id: { lt: apres } } : {}) },
    orderBy: { id: 'desc' },
    take: taille + 1,
    select: {
      id: true,
      note: true,
      text: true,
      replyText: true,
      sizeFit: true,
      createdAt: true,
      author: { select: { firstName: true, lastName: true } },
    },
  });
  const page = enPage(lot, taille, (l) => ({ i: l.id }));
  return {
    elements: page.elements.map((l) => ({
      id: l.id,
      note: l.note,
      text: l.text,
      authorName: nomAuteur(l.author.firstName, l.author.lastName),
      reply: l.replyText,
      sizeFit: l.sizeFit,
      createdAt: l.createdAt.toISOString(),
    })),
    curseurSuivant: page.curseurSuivant,
  };
}

// ── Les directs ─────────────────────────────────────────────────────────────

const SELECT_DIRECT = {
  id: true,
  title: true,
  posterUrl: true,
  status: true,
  scheduledStartAt: true,
  recordingUrl: true,
} as const satisfies Prisma.LiveStreamSelect;

type LigneDirect = Prisma.LiveStreamGetPayload<{ select: typeof SELECT_DIRECT }>;

const versDirect = (l: LigneDirect): contrat.StorefrontLive => ({
  id: l.id,
  title: l.title,
  posterUrl: https(l.posterUrl),
  status: l.status,
  scheduledStartAt: l.scheduledStartAt.toISOString(),
  hasReplay: https(l.recordingUrl) !== null,
});

/**
 * Un direct prévu dont l'heure est passée depuis plus d'une heure sans avoir
 * commencé n'est plus « à venir » : la vendeuse l'a oublié, on ne l'annonce pas.
 */
export const RETARD_TOLERE_MS = 60 * 60 * 1000;

/** Revue F1.19 — au-delà, un direct « en cours » est tenu pour oublié. */
export const DIRECT_MAX_MS = 12 * 60 * 60 * 1000;

/** En cours d'abord, puis les prévus dans l'ordre ; les passés avec replay, paginés. */
export async function directs(
  db: PrismaClient,
  ref: string,
  curseur: string | undefined,
  taille: number,
  maintenant: Date = new Date(),
): Promise<contrat.StorefrontLives> {
  const { id: shopId } = await resoudre(db, ref);
  const apres = idApres(curseur);
  const [enCours, prevus, passes] = await Promise.all([
    db.liveStream.findMany({
      where: { shopId, status: { in: ['ongoing', 'paused'] } },
      orderBy: { scheduledStartAt: 'asc' },
      take: contrat.UPCOMING_LIVES_MAX,
      select: SELECT_DIRECT,
    }),
    db.liveStream.findMany({
      where: {
        shopId,
        status: 'scheduled',
        scheduledStartAt: { gte: new Date(maintenant.getTime() - RETARD_TOLERE_MS) },
      },
      orderBy: { scheduledStartAt: 'asc' },
      take: contrat.UPCOMING_LIVES_MAX,
      select: SELECT_DIRECT,
    }),
    db.liveStream.findMany({
      where: {
        shopId,
        status: 'ended',
        recordingUrl: { startsWith: 'https://' },
        ...(apres ? { id: { lt: apres } } : {}),
      },
      orderBy: { id: 'desc' },
      take: taille + 1,
      select: SELECT_DIRECT,
    }),
  ]);
  const page = enPage(passes, taille, (l) => ({ i: l.id }));
  return {
    upcoming: [...enCours, ...prevus].slice(0, contrat.UPCOMING_LIVES_MAX).map(versDirect),
    past: { elements: page.elements.map(versDirect), curseurSuivant: page.curseurSuivant },
  };
}

// ── La fiche publique (RV-5, RV-6) ──────────────────────────────────────────

/** RV-5, RV-6 — la fiche publique : en ligne ou masquée, d'une boutique vivante. */
export async function fiche(
  db: PrismaClient,
  stockage: Stockage,
  articleId: string,
  /** V2-12 (F7.24) — la personne connectée, pour SON prix de palier ; `null` : anonyme. */
  viewerId: string | null = null,
): Promise<contrat.ArticlePublic> {
  if (!estUuid(articleId)) throw erreurs.introuvable();
  const l = await db.article.findFirst({
    where: {
      id: articleId.toLowerCase(),
      deletedAt: null,
      status: { in: ['online', 'hidden'] },
      shop: { deletedAt: null },
    },
    select: {
      id: true,
      shopId: true,
      name: true,
      description: true,
      priceAriary: true,
      originalPriceAriary: true,
      promoEndsAt: true,
      universeKey: true,
      categoryId: true,
      brand: true,
      material: true,
      status: true,
      directPurchaseEnabled: true,
      clothingCondition: true,
      measurements: true,
      hasMeasurements: true,
      shop: {
        select: {
          ...SELECT_RESUME_BOUTIQUE,
          salesFrozen: true,
          averageShippingDelay: true,
          shippingDelaySample: true,
          declaredShippingDays: true,
          // F1.15 (RA-3) — lu pour un booléen, jamais renvoyé.
          mobileMoneyMsisdn: true,
        },
      },
      photos: { select: { id: true, storageKey: true }, orderBy: { position: 'asc' } },
      variantes: {
        where: { archivedAt: null },
        select: {
          id: true,
          taille: true,
          couleur: true,
          stockQuantity: true,
          reservedQuantity: true,
        },
      },
    },
  });
  if (!l) throw erreurs.introuvable();
  const variants = [...l.variantes]
    .sort(
      (a, b) =>
        // L'ordre de la grille de la vendeuse : taille, puis couleur.
        article.comparerTailles(a.taille, b.taille) || a.couleur.localeCompare(b.couleur, 'fr'),
    )
    .map((v) => {
      const available = Math.max(0, v.stockQuantity - v.reservedQuantity);
      return { id: v.id, size: v.taille, color: v.couleur, available, soldOut: available === 0 };
    });
  const soldOut = variants.every((v) => v.soldOut);
  const listed = l.status === 'online';
  // F1.15 (RA-3) — la même règle que le moteur de réservation (`verrouiller`) ;
  // `achat.test.ts` éprouve les deux ensemble, cas par cas (revue).
  const paymentOpen = encaissementOuvert(l.shop);
  return {
    id: l.id,
    boutique: resumeBoutique(l.shop),
    name: l.name,
    description: l.description,
    priceAriary: l.priceAriary,
    promo: promoDe(l),
    universeKey: l.universeKey as contrat.ArticlePublic['universeKey'],
    categoryId: l.categoryId,
    brand: l.brand,
    material: l.material,
    condition: l.clothingCondition,
    measurements: mesuresDe(l.measurements),
    measured: l.hasMeasurements,
    photos: l.photos.map((p) => ({ id: p.id, urls: urlsPhoto(stockage, p.storageKey) })),
    variants,
    soldOut,
    buyable: listed && !soldOut && !l.shop.salesFrozen && l.directPurchaseEnabled,
    salesOpen: !l.shop.salesFrozen,
    directPurchase: l.directPurchaseEnabled,
    paymentOpen,
    averageShippingDelayH: l.shop.averageShippingDelay,
    shippingDelay: shipping.delaiAnnonce(l.shop),
    listed,
    tierOffer: await fidelite.offres.pourArticle(db, viewerId, {
      id: l.id,
      shopId: l.shopId,
      categoryId: l.categoryId,
      priceAriary: l.priceAriary,
      originalPriceAriary: promoDe(l)?.originalPriceAriary ?? null,
    }),
  };
}

// ── La propriétaire (D3) ────────────────────────────────────────────────────

/** D3 — « À propos » : une chaîne vide efface. Renvoie la description écrite. */
export async function fixerDescription(
  db: PrismaClient,
  userId: string,
  saisie: contrat.ShopDescription,
): Promise<string | null> {
  const description = saisie.description ? saisie.description : null;
  const { count } = await db.shop.updateMany({
    where: { userId, deletedAt: null },
    data: { description },
  });
  if (count === 0) throw ERREURS.BOUTIQUE_ABSENTE();
  return description;
}
