/**
 * V2-5 — le fil « Abonnements » (F7.17, R-Q5)
 *
 * Trois lectures sur les boutiques suivies, puis un tri en mémoire :
 * 1. les directs en cours, et ceux prévus dans les 7 jours ;
 * 2. les articles mis en ligne ces 7 jours, **regroupés par boutique et par
 *    jour** (heure de Madagascar) : une carte par groupe ;
 * 3. les promotions en cours.
 * Les directs en cours passent devant, le reste du plus récent au plus
 * ancien. Fil vide : des suggestions (les nouveautés de toutes les
 * boutiques), rendues à part.
 */
import { feed as contrat } from '@jp/contracts';
import type { PrismaClient } from '../../genere/prisma/client.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { vitrine } from '../catalogue/index.js';
import { resumeBoutique, SELECT_RESUME_BOUTIQUE } from '../identite/index.js';

const JOUR_MS = 24 * 3_600_000;
/** UTC+3 : le jour malgache d'une date. */
const DECALAGE_MG_MS = 3 * 3_600_000;
/** Assez d'articles lus pour remplir les cartes d'une semaine active. */
const ARTICLES_LUS = 300;

/** `2026-11-07` — le jour d'une date à Antananarivo. */
export function jourMalgache(d: Date): string {
  return new Date(d.getTime() + DECALAGE_MG_MS).toISOString().slice(0, 10);
}

const SELECT_ARTICLE = {
  ...vitrine.SELECT_TUILE,
  publishedAt: true,
  updatedAt: true,
} as const;

export async function fil(
  db: PrismaClient,
  stockage: Stockage,
  userId: string,
  maintenant: Date = new Date(),
): Promise<contrat.Feed> {
  const suivis = await db.follow.findMany({
    where: { followerId: userId, type: 'shop' },
    select: { followedId: true },
  });
  const boutiques = suivis.length
    ? await db.shop.findMany({
        where: { userId: { in: suivis.map((s) => s.followedId) }, deletedAt: null },
        select: SELECT_RESUME_BOUTIQUE,
      })
    : [];
  const resume = new Map(boutiques.map((b) => [b.id, resumeBoutique(b)]));
  const ids = [...resume.keys()];
  const depuis = new Date(maintenant.getTime() - contrat.FEED_JOURS * JOUR_MS);

  const [directs, nouveaux, promos] = ids.length
    ? await Promise.all([
        db.liveStream.findMany({
          where: {
            shopId: { in: ids },
            OR: [
              { status: { in: ['ongoing', 'paused'] } },
              {
                status: 'scheduled',
                scheduledStartAt: {
                  gte: new Date(maintenant.getTime() - 3_600_000),
                  lte: new Date(maintenant.getTime() + contrat.FEED_JOURS * JOUR_MS),
                },
              },
            ],
          },
          select: {
            id: true,
            shopId: true,
            title: true,
            status: true,
            scheduledStartAt: true,
            startedAt: true,
          },
        }),
        db.article.findMany({
          where: {
            shopId: { in: ids },
            status: 'online',
            deletedAt: null,
            publishedAt: { gte: depuis },
          },
          orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
          take: ARTICLES_LUS,
          select: SELECT_ARTICLE,
        }),
        db.article.findMany({
          where: {
            shopId: { in: ids },
            status: 'online',
            deletedAt: null,
            originalPriceAriary: { not: null },
            promoEndsAt: { gt: maintenant },
          },
          orderBy: { updatedAt: 'desc' },
          take: contrat.FEED_MAX,
          select: SELECT_ARTICLE,
        }),
      ])
    : [[], [], []];

  const cartes: { readonly vif: boolean; readonly item: contrat.FeedItem }[] = [];

  for (const d of directs) {
    const boutique = resume.get(d.shopId);
    if (!boutique) continue;
    const vif = d.status === 'ongoing' || d.status === 'paused';
    cartes.push({
      vif,
      item: {
        type: 'direct',
        at: (vif ? (d.startedAt ?? d.scheduledStartAt) : d.scheduledStartAt).toISOString(),
        boutique,
        direct: {
          id: d.id,
          title: d.title,
          status: d.status,
          scheduledStartAt: d.scheduledStartAt.toISOString(),
        },
      },
    });
  }

  // Une carte par (boutique, jour) : les articles arrivent du plus récent au
  // plus ancien, le premier vu d'un groupe en donne la date.
  const groupes = new Map<
    string,
    { boutique: string; jour: string; at: Date; articles: typeof nouveaux }
  >();
  for (const a of nouveaux) {
    if (!a.publishedAt) continue;
    const jour = jourMalgache(a.publishedAt);
    const cle = `${a.shopId}|${jour}`;
    const g = groupes.get(cle) ?? { boutique: a.shopId, jour, at: a.publishedAt, articles: [] };
    g.articles.push(a);
    groupes.set(cle, g);
  }
  for (const g of groupes.values()) {
    const boutique = resume.get(g.boutique);
    if (!boutique) continue;
    cartes.push({
      vif: false,
      item: {
        type: 'nouveautes',
        at: g.at.toISOString(),
        boutique,
        jour: g.jour,
        count: g.articles.length,
        articles: g.articles
          .slice(0, contrat.NOUVEAUTES_PAR_CARTE)
          .map((a) => vitrine.versTuile(stockage, a)),
      },
    });
  }

  for (const a of promos) {
    const boutique = resume.get(a.shopId);
    const tuile = vitrine.versTuile(stockage, a);
    // Une promotion finie mais pas encore balayée ne s'affiche pas (V2-2).
    if (!boutique || !tuile.promo) continue;
    cartes.push({
      vif: false,
      item: { type: 'promo', at: a.updatedAt.toISOString(), boutique, article: tuile },
    });
  }

  const elements = cartes
    .sort((x, y) =>
      x.vif !== y.vif
        ? x.vif
          ? -1
          : 1
        : x.item.at < y.item.at
          ? 1
          : x.item.at > y.item.at
            ? -1
            : 0,
    )
    .slice(0, contrat.FEED_MAX)
    .map((c) => c.item);

  return {
    following: ids.length,
    elements,
    suggestions: elements.length === 0 ? await suggestions(db, stockage, ids) : [],
  };
}

/** Les dernières nouveautés des autres boutiques : de quoi trouver qui suivre. */
async function suggestions(
  db: PrismaClient,
  stockage: Stockage,
  exclues: readonly string[],
): Promise<contrat.Feed['suggestions']> {
  const lot = await db.article.findMany({
    where: {
      status: 'online',
      deletedAt: null,
      shop: { deletedAt: null },
      ...(exclues.length ? { shopId: { notIn: [...exclues] } } : {}),
    },
    orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
    take: contrat.SUGGESTIONS_MAX,
    select: { ...vitrine.SELECT_TUILE, shop: { select: SELECT_RESUME_BOUTIQUE } },
  });
  return lot.map((a) => ({ ...vitrine.versTuile(stockage, a), boutique: resumeBoutique(a.shop) }));
}
