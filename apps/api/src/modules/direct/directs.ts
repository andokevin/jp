/**
 * V2-4a — le direct, sans la vidéo (F2.1, F2.3, F2.4, F2.10, F2.11, F2.15)
 *
 * La machine à états : `scheduled → ongoing ⇄ paused → ended`. Chaque
 * écriture verrouille la ligne du direct (`FOR UPDATE`) ; l'index unique
 * partiel `live_stream_un_vivant_par_boutique` garantit un seul direct
 * vivant par boutique, même sous deux démarrages simultanés.
 *
 * « Je prends » n'est pas ici : c'est `POST /reservations` (F1.10), origine
 * `direct`. Ce module lit ces réservations pour le panneau et le bilan.
 */
import { live as contrat } from '@jp/contracts';
import type { Prisma, PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { depuisCurseur, enPage } from '../../plateforme/pagination.js';
import type { Stockage } from '../../plateforme/stockage.js';
import { estUuid } from '../../plateforme/uuid.js';
import { service as catalogue } from '../catalogue/index.js';
import { resumeBoutique, SELECT_RESUME_BOUTIQUE } from '../identite/index.js';
import { ERREURS } from './erreurs.js';
import type { PrestataireVideo } from './video.js';

const TAILLE_PAGE = 20;
/** Un direct ne se planifie pas dans le passé — cinq minutes de grâce pour l'horloge. */
const GRACE_MS = 5 * 60 * 1000;

type Statut = contrat.LiveOwn['status'];

interface LigneDirect {
  readonly id: string;
  readonly status: Statut;
  readonly started_at: Date | null;
  readonly ingest_ref: string | null;
}

/** Le direct `liveId` de `shopId`, verrouillé ; 404 s'il n'est pas à elle. */
async function viser(
  tx: Prisma.TransactionClient,
  shopId: string,
  liveId: string,
): Promise<LigneDirect> {
  if (!estUuid(liveId)) throw erreurs.introuvable();
  const [d] = await tx.$queryRaw<LigneDirect[]>`
    SELECT id, status, started_at, ingest_ref FROM live_stream
     WHERE id = ${liveId}::uuid AND shop_id = ${shopId}::uuid
     FOR UPDATE`;
  if (!d) throw erreurs.introuvable();
  return d;
}

/** Les articles cités : à la boutique, en ligne, non supprimés ; sinon 400 sur `articleIds`. */
async function exigerArticles(
  tx: Prisma.TransactionClient,
  shopId: string,
  ids: readonly string[],
) {
  if (ids.length === 0) return;
  const n = await tx.article.count({
    where: { id: { in: [...ids] }, shopId, status: 'online', deletedAt: null },
  });
  if (n !== ids.length) throw erreurs.requeteInvalide({ articleIds: 'indisponible' });
}

/**
 * La liste préparée, dans l'ordre reçu. Un article retiré de la liste ne
 * disparaît que s'il n'a jamais été montré : sa minute à l'écran sert le
 * replay (F2.16).
 */
async function poserArticles(tx: Prisma.TransactionClient, liveId: string, ids: readonly string[]) {
  await tx.liveStreamArticle.deleteMany({
    where: { liveStreamId: liveId, articleId: { notIn: [...ids] }, onscreenAt: null },
  });
  for (const [position, articleId] of ids.entries()) {
    await tx.liveStreamArticle.upsert({
      where: { liveStreamId_articleId: { liveStreamId: liveId, articleId } },
      create: { liveStreamId: liveId, articleId, position },
      update: { position },
    });
  }
}

/** Le disponible d'un article : stock moins réservé, sur ses variantes actives. */
function disponible(variantes: readonly { stockQuantity: number; reservedQuantity: number }[]) {
  return variantes.reduce((n, v) => n + Math.max(0, v.stockQuantity - v.reservedQuantity), 0);
}

const SELECT_ARTICLE = {
  id: true,
  name: true,
  priceAriary: true,
  originalPriceAriary: true,
  promoEndsAt: true,
  photos: { select: { storageKey: true }, orderBy: { position: 'asc' }, take: 1 },
  variantes: {
    where: { archivedAt: null },
    select: { stockQuantity: true, reservedQuantity: true },
  },
} as const satisfies Prisma.ArticleSelect;

/** Les articles préparés d'un direct, dans l'ordre, avec leur disponible. */
async function articlesDe(
  db: Prisma.TransactionClient,
  stockage: Stockage,
  liveId: string,
): Promise<contrat.LiveArticle[]> {
  const lignes = await db.liveStreamArticle.findMany({
    where: { liveStreamId: liveId, article: { deletedAt: null } },
    orderBy: [{ position: 'asc' }, { articleId: 'asc' }],
    select: { onscreenAt: true, article: { select: SELECT_ARTICLE } },
  });
  return lignes.map(({ onscreenAt, article: a }) => {
    const reste = disponible(a.variantes);
    const photo = a.photos[0];
    return {
      id: a.id,
      name: a.name,
      priceAriary: a.priceAriary,
      promo: catalogue.promo.de(a),
      thumb: photo ? catalogue.photo.urls(stockage, photo.storageKey).thumb : null,
      available: reste,
      soldOut: reste === 0,
      onscreenAt: onscreenAt?.toISOString() ?? null,
    };
  });
}

/** F2.15 — le bilan, calculé depuis les réservations et commandes du direct. */
async function calculerBilan(
  tx: Prisma.TransactionClient,
  liveId: string,
  debut: Date | null,
  fin: Date,
): Promise<contrat.LiveReport> {
  const [r] = await tx.$queryRaw<{ vendus: number; expirees: number }[]>`
    SELECT COALESCE(SUM(quantity) FILTER (WHERE status = 'consumed'), 0)::int AS vendus,
           COUNT(*) FILTER (WHERE status = 'expired')::int AS expirees
      FROM reservation WHERE live_stream_id = ${liveId}::uuid`;
  const [c] = await tx.$queryRaw<{ ca: number }[]>`
    SELECT COALESCE(SUM(l.unit_price::bigint * l.quantity), 0)::int AS ca
      FROM order_line l JOIN sales_order o ON o.id = l.order_id
     WHERE o.live_stream_id = ${liveId}::uuid
       AND o.status NOT IN ('draft', 'awaiting_payment', 'cancelled', 'refunded')`;
  const invendus = await tx.$queryRaw<{ id: string; name: string }[]>`
    SELECT a.id, a.name FROM live_stream_article la JOIN article a ON a.id = la.article_id
     WHERE la.live_stream_id = ${liveId}::uuid AND la.onscreen_at IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM reservation r JOIN variant v ON v.id = r.variant_id
          WHERE r.live_stream_id = ${liveId}::uuid AND v.article_id = a.id)
     ORDER BY la.position`;
  return {
    durationS: debut ? Math.max(0, Math.round((fin.getTime() - debut.getTime()) / 1000)) : 0,
    soldCount: r?.vendus ?? 0,
    revenue: c?.ca ?? 0,
    expiredCount: r?.expirees ?? 0,
    unsold: invendus,
  };
}

/** Le bilan rangé en base, relu tel quel. */
function bilanDe(
  b: {
    durationS: number;
    soldCount: number;
    revenue: number;
    expiredCount: number;
    unsoldArticles: unknown;
  } | null,
): contrat.LiveReport | null {
  if (!b) return null;
  const invendus = Array.isArray(b.unsoldArticles)
    ? (b.unsoldArticles as { id: string; name: string }[])
    : [];
  return {
    durationS: b.durationS,
    soldCount: b.soldCount,
    revenue: b.revenue,
    expiredCount: b.expiredCount,
    unsold: invendus,
  };
}

/**
 * Une erreur venue de l'index « un seul direct vivant par boutique » : le
 * filet, si deux démarrages passaient le verrou de la boutique (impossible
 * aujourd'hui) — Prisma la rend en `P2002`, sans le nom de l'index.
 */
function estDoublonVivant(e: unknown): boolean {
  const x = e as { code?: unknown; message?: unknown } | null;
  return (
    x?.code === 'P2002' || String(x?.message ?? '').includes('live_stream_un_vivant_par_boutique')
  );
}

export function directs(video: PrestataireVideo) {
  /** Le panneau de la boutique (F2.14). */
  async function lire(
    db: PrismaClient | Prisma.TransactionClient,
    stockage: Stockage,
    shopId: string,
    liveId: string,
  ): Promise<contrat.LiveOwn> {
    if (!estUuid(liveId)) throw erreurs.introuvable();
    const d = await db.liveStream.findFirst({
      where: { id: liveId, shopId },
      select: {
        id: true,
        title: true,
        status: true,
        scheduledStartAt: true,
        startedAt: true,
        endedAt: true,
        onscreenArticleId: true,
        playbackUrl: true,
        bilan: true,
      },
    });
    if (!d) throw erreurs.introuvable();
    const [articles, parEtat] = await Promise.all([
      articlesDe(db, stockage, liveId),
      db.reservation.groupBy({
        by: ['status'],
        where: { directId: liveId },
        _count: { _all: true },
      }),
    ]);
    const compte = (s: string) => parEtat.find((x) => x.status === s)?._count._all ?? 0;
    return {
      id: d.id,
      title: d.title,
      status: d.status,
      scheduledStartAt: d.scheduledStartAt.toISOString(),
      startedAt: d.startedAt?.toISOString() ?? null,
      endedAt: d.endedAt?.toISOString() ?? null,
      onscreenArticleId: d.onscreenArticleId,
      articles,
      reservations: {
        active: compte('active'),
        queued: compte('queued'),
        consumed: compte('consumed'),
      },
      // L'adresse d'envoi n'est pas gardée : le prestataire factice n'en rend pas (V2-4b).
      video: { provider: video.nom, ingestUrl: null, playbackUrl: d.playbackUrl },
      report: bilanDe(d.bilan),
    };
  }

  return {
    lire,

    /** F2.1 — planifier (ou préparer pour tout de suite) un direct. */
    async creer(
      db: PrismaClient,
      stockage: Stockage,
      shopId: string,
      saisie: contrat.LiveCreate,
      maintenant: Date = new Date(),
    ): Promise<contrat.LiveOwn> {
      const debut = saisie.scheduledStartAt ? new Date(saisie.scheduledStartAt) : maintenant;
      const ecart = debut.getTime() - maintenant.getTime();
      if (ecart < -GRACE_MS) throw erreurs.requeteInvalide({ scheduledStartAt: 'passe' });
      if (ecart > contrat.LIVE_PLANIF_MAX_JOURS * 24 * 3_600_000) {
        throw erreurs.requeteInvalide({ scheduledStartAt: 'trop_tard' });
      }
      const id = await db.$transaction(async (tx) => {
        await exigerArticles(tx, shopId, saisie.articleIds);
        const d = await tx.liveStream.create({
          data: { shopId, title: saisie.title, scheduledStartAt: debut },
          select: { id: true },
        });
        await poserArticles(tx, d.id, saisie.articleIds);
        return d.id;
      });
      return lire(db, stockage, shopId, id);
    },

    /** « Mes directs » : les vivants et à venir d'abord, puis les plus récents. */
    async lister(
      db: PrismaClient,
      shopId: string,
      curseur: string | undefined,
    ): Promise<contrat.LiveSummaryPage> {
      const c = depuisCurseur(curseur);
      const apres = c && typeof c['i'] === 'string' && estUuid(c['i']) ? c['i'] : null;
      const lot = await db.liveStream.findMany({
        where: { shopId, ...(apres ? { id: { lt: apres } } : {}) },
        orderBy: { id: 'desc' },
        take: TAILLE_PAGE + 1,
        select: {
          id: true,
          title: true,
          status: true,
          scheduledStartAt: true,
          _count: { select: { articles: true } },
        },
      });
      const page = enPage(lot, TAILLE_PAGE, (d) => ({ i: d.id }));
      return {
        elements: page.elements.map((d) => ({
          id: d.id,
          title: d.title,
          status: d.status,
          scheduledStartAt: d.scheduledStartAt.toISOString(),
          articleCount: d._count.articles,
        })),
        curseurSuivant: page.curseurSuivant,
      };
    },

    /**
     * F2.3 — démarrer, ou reprendre après une pause. Le passage d'état est
     * écrit d'abord (l'index unique tranche entre deux démarrages), l'entrée
     * vidéo est demandée ensuite, hors transaction : un prestataire lent ne
     * tient pas de verrou. Rend `premiere` au premier démarrage.
     */
    async demarrer(
      db: PrismaClient,
      stockage: Stockage,
      shopId: string,
      liveId: string,
      maintenant: Date = new Date(),
    ): Promise<{ readonly fiche: contrat.LiveOwn; readonly premiere: boolean }> {
      let premiere = false;
      let ingest: string | null = null;
      try {
        await db.$transaction(async (tx) => {
          // La boutique d'abord, verrouillée : deux démarrages de deux directs
          // différents s'attendent ici, et le second voit le premier vivant.
          await tx.$queryRaw`SELECT id FROM shop WHERE id = ${shopId}::uuid FOR UPDATE`;
          const d = await viser(tx, shopId, liveId);
          if (d.status === 'ongoing') return;
          if (d.status === 'ended') throw ERREURS.DIRECT_ETAT();
          const autre = await tx.liveStream.findFirst({
            where: { shopId, status: { in: ['ongoing', 'paused'] }, id: { not: liveId } },
            select: { id: true },
          });
          if (autre) throw ERREURS.DIRECT_DEJA_EN_COURS();
          premiere = d.started_at === null;
          ingest = d.ingest_ref;
          await tx.liveStream.update({
            where: { id: liveId },
            data: { status: 'ongoing', ...(premiere ? { startedAt: maintenant } : {}) },
          });
        });
      } catch (e) {
        if (estDoublonVivant(e)) throw ERREURS.DIRECT_DEJA_EN_COURS();
        throw e;
      }
      if (premiere && ingest === null) {
        const i = await video.creerIngest(liveId);
        await db.liveStream.update({
          where: { id: liveId },
          data: { ingestRef: i.ingestRef, playbackUrl: i.playbackUrl },
        });
      }
      return { fiche: await lire(db, stockage, shopId, liveId), premiere };
    },

    /** F2.13 — une pause (coupure, changement de pièce) : l'article à l'écran reste. */
    async pause(
      db: PrismaClient,
      stockage: Stockage,
      shopId: string,
      liveId: string,
    ): Promise<contrat.LiveOwn> {
      await db.$transaction(async (tx) => {
        const d = await viser(tx, shopId, liveId);
        if (d.status === 'paused') return;
        if (d.status !== 'ongoing') throw ERREURS.DIRECT_ETAT();
        await tx.liveStream.update({ where: { id: liveId }, data: { status: 'paused' } });
      });
      return lire(db, stockage, shopId, liveId);
    },

    /**
     * F2.3, F2.15 — arrêter : l'état `ended`, plus d'article à l'écran, le
     * bilan rangé. Un direct jamais démarré s'arrête aussi (il est annulé :
     * sans bilan). Rejouer ne change rien.
     */
    async arreter(
      db: PrismaClient,
      stockage: Stockage,
      shopId: string,
      liveId: string,
      maintenant: Date = new Date(),
    ): Promise<contrat.LiveOwn> {
      const ingest = await db.$transaction(async (tx) => {
        const d = await viser(tx, shopId, liveId);
        if (d.status === 'ended') return null;
        await tx.liveStream.update({
          where: { id: liveId },
          data: { status: 'ended', endedAt: maintenant, onscreenArticleId: null },
        });
        if (d.started_at !== null) {
          const b = await calculerBilan(tx, liveId, d.started_at, maintenant);
          await tx.liveStreamReport.create({
            data: {
              liveStreamId: liveId,
              durationS: b.durationS,
              soldCount: b.soldCount,
              revenue: b.revenue,
              expiredCount: b.expiredCount,
              unsoldArticles: b.unsold,
            },
          });
        }
        return d.ingest_ref;
      });
      if (ingest) await video.arreterIngest(ingest);
      return lire(db, stockage, shopId, liveId);
    },

    /** La liste préparée — tant que le direct n'est pas terminé. */
    async fixerArticles(
      db: PrismaClient,
      stockage: Stockage,
      shopId: string,
      liveId: string,
      saisie: contrat.LiveArticles,
    ): Promise<contrat.LiveOwn> {
      await db.$transaction(async (tx) => {
        const d = await viser(tx, shopId, liveId);
        if (d.status === 'ended') throw ERREURS.DIRECT_ETAT();
        await exigerArticles(tx, shopId, saisie.articleIds);
        await poserArticles(tx, liveId, saisie.articleIds);
      });
      return lire(db, stockage, shopId, liveId);
    },

    /**
     * F2.4 — l'article montré. En direct seulement. Un article de la boutique
     * hors liste y entre (on crée aussi en direct, F1.1). La PREMIÈRE minute
     * à l'écran est gardée : elle rendra le replay achetable (F2.16).
     */
    async mettreALecran(
      db: PrismaClient,
      stockage: Stockage,
      shopId: string,
      liveId: string,
      saisie: contrat.LiveOnscreen,
      maintenant: Date = new Date(),
    ): Promise<contrat.LiveOwn> {
      await db.$transaction(async (tx) => {
        const d = await viser(tx, shopId, liveId);
        if (d.status !== 'ongoing' && d.status !== 'paused') throw ERREURS.DIRECT_ETAT();
        if (saisie.articleId !== null) {
          await exigerArticles(tx, shopId, [saisie.articleId]);
          const n = await tx.liveStreamArticle.count({ where: { liveStreamId: liveId } });
          await tx.liveStreamArticle.upsert({
            where: {
              liveStreamId_articleId: { liveStreamId: liveId, articleId: saisie.articleId },
            },
            create: {
              liveStreamId: liveId,
              articleId: saisie.articleId,
              position: n,
              onscreenAt: maintenant,
            },
            update: {},
          });
          await tx.liveStreamArticle.updateMany({
            where: { liveStreamId: liveId, articleId: saisie.articleId, onscreenAt: null },
            data: { onscreenAt: maintenant },
          });
        }
        await tx.liveStream.update({
          where: { id: liveId },
          data: { onscreenArticleId: saisie.articleId },
        });
      });
      return lire(db, stockage, shopId, liveId);
    },

    /** `GET /directs` — les directs vivants, pour l'accueil. */
    async enCours(db: PrismaClient): Promise<contrat.LiveNowList> {
      const lot = await db.liveStream.findMany({
        where: { status: { in: ['ongoing', 'paused'] }, shop: { deletedAt: null } },
        orderBy: { startedAt: 'desc' },
        take: 20,
        select: {
          id: true,
          title: true,
          startedAt: true,
          shop: { select: SELECT_RESUME_BOUTIQUE },
        },
      });
      return {
        elements: lot.map((d) => ({
          id: d.id,
          title: d.title,
          boutique: resumeBoutique(d.shop),
          startedAt: d.startedAt?.toISOString() ?? null,
        })),
      };
    },

    /** `GET /directs/:id` — public : l'état, l'article à l'écran et ses variantes. */
    async public(
      db: PrismaClient,
      stockage: Stockage,
      liveId: string,
    ): Promise<contrat.LivePublic> {
      if (!estUuid(liveId)) throw erreurs.introuvable();
      const d = await db.liveStream.findFirst({
        where: { id: liveId, shop: { deletedAt: null } },
        select: {
          id: true,
          title: true,
          status: true,
          scheduledStartAt: true,
          startedAt: true,
          playbackUrl: true,
          onscreenArticleId: true,
          shop: { select: SELECT_RESUME_BOUTIQUE },
        },
      });
      if (!d) throw erreurs.introuvable();
      const [articles, montre] = await Promise.all([
        articlesDe(db, stockage, liveId),
        d.onscreenArticleId
          ? db.article.findFirst({
              where: { id: d.onscreenArticleId, deletedAt: null },
              select: {
                ...SELECT_ARTICLE,
                photos: { select: { storageKey: true }, orderBy: { position: 'asc' }, take: 1 },
                variantes: {
                  where: { archivedAt: null },
                  select: {
                    id: true,
                    taille: true,
                    couleur: true,
                    stockQuantity: true,
                    reservedQuantity: true,
                  },
                  orderBy: { createdAt: 'asc' },
                },
              },
            })
          : null,
      ]);
      let onscreen: contrat.LivePublic['onscreen'] = null;
      if (montre) {
        const photo = montre.photos[0];
        const urls = photo ? catalogue.photo.urls(stockage, photo.storageKey) : null;
        const variants = montre.variantes.map((v) => {
          const available = Math.max(0, v.stockQuantity - v.reservedQuantity);
          return {
            id: v.id,
            size: v.taille,
            color: v.couleur,
            available,
            soldOut: available === 0,
          };
        });
        onscreen = {
          id: montre.id,
          name: montre.name,
          priceAriary: montre.priceAriary,
          promo: catalogue.promo.de(montre),
          photo: urls ? { thumb: urls.thumb, list: urls.list } : null,
          variants,
          soldOut: variants.every((v) => v.soldOut),
        };
      }
      return {
        id: d.id,
        boutique: resumeBoutique(d.shop),
        title: d.title,
        status: d.status,
        scheduledStartAt: d.scheduledStartAt.toISOString(),
        startedAt: d.startedAt?.toISOString() ?? null,
        playbackUrl: d.playbackUrl,
        onscreen,
        articles: articles.map((a) => ({
          id: a.id,
          name: a.name,
          priceAriary: a.priceAriary,
          promo: a.promo,
          thumb: a.thumb,
          soldOut: a.soldOut,
        })),
      };
    },

    /**
     * F2.10 — les messages après `apres` (le dernier vu), du plus ancien au
     * plus récent ; sans `apres`, les 50 derniers. La boutique voit aussi les
     * masqués (pour les rétablir), les autres jamais.
     */
    async messages(
      db: PrismaClient,
      liveId: string,
      apres: string | null,
      lecteurId: string | null,
    ): Promise<contrat.LiveMessages> {
      if (!estUuid(liveId)) throw erreurs.introuvable();
      const d = await db.liveStream.findFirst({
        where: { id: liveId },
        select: { shop: { select: { userId: true } } },
      });
      if (!d) throw erreurs.introuvable();
      const proprietaire = d.shop.userId;
      const voitMasques = lecteurId === proprietaire;
      const lus = await db.liveStreamMessage.findMany({
        where: {
          liveStreamId: liveId,
          ...(voitMasques ? {} : { status: 'published' }),
          ...(apres && estUuid(apres) ? { id: { gt: apres } } : {}),
        },
        orderBy: { id: apres ? 'asc' : 'desc' },
        take: contrat.LIVE_MESSAGES_PAGE,
        select: {
          id: true,
          text: true,
          status: true,
          createdAt: true,
          authorId: true,
          author: { select: { firstName: true } },
        },
      });
      const dansLOrdre = apres ? lus : [...lus].reverse();
      return {
        elements: dansLOrdre.map((m) => ({
          id: m.id,
          author: m.author.firstName,
          fromShop: m.authorId === proprietaire,
          text: m.text,
          at: m.createdAt.toISOString(),
          hidden: m.status === 'hidden',
        })),
      };
    },

    /** F2.10 — écrire, pendant le direct seulement. */
    async ecrire(
      db: PrismaClient,
      auteurId: string,
      liveId: string,
      saisie: contrat.LiveMessageCreate,
    ): Promise<contrat.LiveMessage> {
      if (!estUuid(liveId)) throw erreurs.introuvable();
      const d = await db.liveStream.findFirst({
        where: { id: liveId },
        select: { status: true, shop: { select: { userId: true } } },
      });
      if (!d) throw erreurs.introuvable();
      if (d.status !== 'ongoing' && d.status !== 'paused') throw ERREURS.DIRECT_FERME();
      const m = await db.liveStreamMessage.create({
        data: { liveStreamId: liveId, authorId: auteurId, text: saisie.text },
        select: { id: true, text: true, createdAt: true, author: { select: { firstName: true } } },
      });
      return {
        id: m.id,
        author: m.author.firstName,
        fromShop: auteurId === d.shop.userId,
        text: m.text,
        at: m.createdAt.toISOString(),
        hidden: false,
      };
    },

    /** F2.11 — la boutique masque (ou rétablit) un message de son direct. */
    async moderer(
      db: PrismaClient,
      shopId: string,
      liveId: string,
      messageId: string,
      saisie: contrat.LiveMessageModeration,
    ): Promise<void> {
      if (!estUuid(liveId) || !estUuid(messageId)) throw erreurs.introuvable();
      const n = await db.liveStreamMessage.updateMany({
        where: { id: messageId, liveStreamId: liveId, liveStream: { shopId } },
        data: { status: saisie.hidden ? 'hidden' : 'published' },
      });
      if (n.count === 0) throw erreurs.introuvable();
    },
  };
}

export type Directs = ReturnType<typeof directs>;
