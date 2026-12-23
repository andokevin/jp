/**
 * V2-3 — suivre une boutique (F7.1, F7.15, F7.23 ; R-Q1 à R-Q6)
 *
 * Une ligne `follow` (type `shop`) relie l'abonnée au COMPTE propriétaire de
 * la boutique ; la clé primaire `(follower_id, followed_id)` rend un double
 * appui inoffensif. Le compteur public `shop.followers_count` bouge **dans la
 * même transaction que la ligne, et seulement si elle a été écrite** :
 * `INSERT … ON CONFLICT DO NOTHING RETURNING` dit si elle l'a été. Pas de
 * déclencheur : la suppression d'un compte (F0.11) décrémente déjà le
 * compteur à la main avant d'effacer ses lignes, un déclencheur compterait
 * deux fois.
 */
import type { follow as contrat } from '@jp/contracts';
import { date, translate, type Language } from '@jp/i18n';
import { ariary, formatBare } from '@jp/money';
import { Prisma, type PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { depuisCurseur, enPage } from '../../plateforme/pagination.js';
import { estUuid } from '../../plateforme/uuid.js';
import { resumeBoutique, SELECT_RESUME_BOUTIQUE } from '../identite/index.js';
import { ERREURS } from './erreurs.js';

/** Taille d'une page de « Mes abonnements » et de « Mes abonnés ». */
const TAILLE_PAGE = 30;
/** F7.23 — au plus une notification par boutique, par abonnée et par type, sur 24 h. */
const ESPACEMENT_H = 24;
const LANGUES: readonly Language[] = ['mg', 'fr', 'en'];
/**
 * R-U4 — au-delà de trois promotions de boutiques différentes en 24 h, les
 * suivantes se regroupent en UN message (« 4 boutiques suivies en promotion »).
 */
const PROMOS_AVANT_REGROUPEMENT = 3;
const TYPE_PROMO = 'abonnement.promo';
const TYPE_PROMOS_REGROUPEES = 'abonnement.promos';

interface BoutiqueVisee {
  readonly id: string;
  readonly user_id: string;
  readonly followers_count: number;
}

/**
 * RV-3 — la boutique vivante désignée par son identifiant ou son slug,
 * VERROUILLÉE : deux appuis simultanés s'attendent, le compteur reste juste.
 */
async function viser(tx: Prisma.TransactionClient, ref: string): Promise<BoutiqueVisee> {
  const lignes = estUuid(ref)
    ? await tx.$queryRaw<BoutiqueVisee[]>`
        SELECT id, user_id, followers_count FROM shop
         WHERE id = ${ref.toLowerCase()}::uuid AND deleted_at IS NULL FOR UPDATE`
    : await tx.$queryRaw<BoutiqueVisee[]>`
        SELECT id, user_id, followers_count FROM shop
         WHERE slug = ${ref} AND deleted_at IS NULL FOR UPDATE`;
  const s = lignes[0];
  if (!s) throw erreurs.introuvable();
  return s;
}

async function etatDe(
  tx: Prisma.TransactionClient,
  userId: string,
  s: { readonly user_id: string },
  compteur: number,
): Promise<contrat.FollowState> {
  const f = await tx.follow.findUnique({
    where: { followerId_followedId: { followerId: userId, followedId: s.user_id } },
    select: { type: true, promoNotifications: true },
  });
  const suivie = f?.type === 'shop';
  return {
    following: suivie,
    promoNotifications: suivie ? f.promoNotifications : true,
    followersCount: Math.max(0, compteur),
  };
}

/**
 * F7.23 — écrit la notification pour chaque abonnée, une instruction par
 * langue (`INSERT … SELECT`), au plus une par boutique, par abonnée et par
 * type sur 24 h. Rend le nombre de lignes écrites.
 *
 * R-U4, pour les promotions : une abonnée qui a déjà reçu trois promotions
 * en 24 h ne reçoit pas la quatrième ; elle reçoit (une fois) le message
 * regroupé, dont le compte monte ensuite sans nouvelle alerte.
 */
async function diffuser(
  db: PrismaClient,
  o: {
    readonly proprietaire: string;
    readonly type: string;
    readonly donnees: Readonly<Record<string, string>>;
    readonly seulementPromo: boolean;
    readonly textes: (langue: Language) => { readonly titre: string; readonly corps: string };
  },
): Promise<number> {
  const donnees = JSON.stringify(o.donnees);
  let n = 0;
  for (const langue of LANGUES) {
    const { titre, corps } = o.textes(langue);
    n += await db.$executeRaw`
      INSERT INTO notification (id, recipient_id, type, channel, status, title, body, data, sender_id)
      SELECT gen_random_uuid(), f.follower_id, ${o.type}, 'in_app', 'pending', ${titre}, ${corps},
             ${donnees}::jsonb, ${o.proprietaire}::uuid
        FROM follow f
        JOIN app_user u ON u.id = f.follower_id
       WHERE f.followed_id = ${o.proprietaire}::uuid
         AND f.type = 'shop'
         AND u.language = ${langue}::language
         AND u.deleted_at IS NULL
         AND (${o.seulementPromo} = false OR f.promo_notifications)
         AND NOT EXISTS (
           SELECT 1 FROM notification n
            WHERE n.recipient_id = f.follower_id
              AND n.sender_id = ${o.proprietaire}::uuid
              AND n.type = ${o.type}
              AND n.created_at > now() - make_interval(hours => ${ESPACEMENT_H}))
         AND (${o.seulementPromo} = false OR (
           SELECT count(*) FROM notification n
            WHERE n.recipient_id = f.follower_id
              AND n.type = ${TYPE_PROMO}
              AND n.created_at > now() - make_interval(hours => ${ESPACEMENT_H})
         ) < ${PROMOS_AVANT_REGROUPEMENT})`;
  }
  if (o.seulementPromo) await regrouper(db, o.proprietaire);
  return n;
}

/**
 * R-U4 — les abonnées déjà servies trois fois : la boutique s'ajoute au
 * message regroupé du jour (créé au besoin). Le titre porte le compte
 * (promotions reçues + boutiques regroupées) ; une mise à jour ne relance
 * pas d'alerte (le statut ne change pas).
 */
async function regrouper(db: PrismaClient, proprietaire: string): Promise<void> {
  const shop = JSON.stringify([proprietaire]);
  const fenetre = Prisma.sql`now() - make_interval(hours => ${ESPACEMENT_H})`;
  // Les abonnées concernées : promotions gardées, trois promotions reçues,
  // ni la promotion de cette boutique ni elle dans le regroupement du jour.
  const cibles = Prisma.sql`
    SELECT f.follower_id, u.language
      FROM follow f JOIN app_user u ON u.id = f.follower_id
     WHERE f.followed_id = ${proprietaire}::uuid AND f.type = 'shop'
       AND f.promo_notifications AND u.deleted_at IS NULL
       AND (SELECT count(*) FROM notification n
             WHERE n.recipient_id = f.follower_id AND n.type = ${TYPE_PROMO}
               AND n.created_at > ${fenetre}) >= ${PROMOS_AVANT_REGROUPEMENT}
       AND NOT EXISTS (SELECT 1 FROM notification n
             WHERE n.recipient_id = f.follower_id AND n.sender_id = ${proprietaire}::uuid
               AND n.type = ${TYPE_PROMO} AND n.created_at > ${fenetre})
       AND NOT EXISTS (SELECT 1 FROM notification g
             WHERE g.recipient_id = f.follower_id AND g.type = ${TYPE_PROMOS_REGROUPEES}
               AND g.created_at > ${fenetre} AND g.data->'shops' @> ${shop}::jsonb)`;
  for (const langue of LANGUES) {
    // Le titre est écrit avec « {count} » en clair, remplacé en SQL.
    const titre = translate('notification.follow_promos.title', langue, { count: '{count}' });
    const corps = translate('notification.follow_promos.body', langue);
    // 1. Un regroupement du jour existe : la boutique s'y ajoute.
    await db.$executeRaw`
      UPDATE notification g
         SET data = jsonb_set(g.data, '{shops}', (g.data->'shops') || ${shop}::jsonb),
             title = replace(${titre}, '{count}', (${PROMOS_AVANT_REGROUPEMENT}
                       + jsonb_array_length(g.data->'shops') + 1)::text)
        FROM (${cibles}) c
       WHERE g.recipient_id = c.follower_id AND c.language = ${langue}::language
         AND g.type = ${TYPE_PROMOS_REGROUPEES} AND g.created_at > ${fenetre}`;
    // 2. Sinon : le message regroupé naît, une seule alerte pour la journée.
    await db.$executeRaw`
      INSERT INTO notification (id, recipient_id, type, channel, status, title, body, data)
      SELECT gen_random_uuid(), c.follower_id, ${TYPE_PROMOS_REGROUPEES}, 'in_app', 'pending',
             replace(${titre}, '{count}', ${String(PROMOS_AVANT_REGROUPEMENT + 1)}), ${corps},
             jsonb_build_object('shops', ${shop}::jsonb)
        FROM (${cibles}) c
       WHERE c.language = ${langue}::language
         AND NOT EXISTS (SELECT 1 FROM notification g
               WHERE g.recipient_id = c.follower_id AND g.type = ${TYPE_PROMOS_REGROUPEES}
                 AND g.created_at > ${fenetre})`;
  }
}

export const abonnements = {
  /** L'état de l'abonnement de `userId` à la boutique `ref`. */
  async etat(db: PrismaClient, userId: string, ref: string): Promise<contrat.FollowState> {
    return db.$transaction(async (tx) => {
      const s = await viser(tx, ref);
      return etatDe(tx, userId, s, s.followers_count);
    });
  },

  /** R-Q1 — suivre : un appui, idempotent. Sa propre boutique : 409. */
  async suivre(db: PrismaClient, userId: string, ref: string): Promise<contrat.FollowState> {
    return db.$transaction(async (tx) => {
      const s = await viser(tx, ref);
      if (s.user_id === userId) throw ERREURS.ABONNEMENT_SOI();
      const ecrite = await tx.$queryRaw<{ ok: number }[]>`
        INSERT INTO follow (follower_id, followed_id, type)
        VALUES (${userId}::uuid, ${s.user_id}::uuid, 'shop')
        ON CONFLICT DO NOTHING
        RETURNING 1 AS ok`;
      let compteur = s.followers_count;
      if (ecrite.length > 0) {
        await tx.$executeRaw`UPDATE shop SET followers_count = followers_count + 1 WHERE id = ${s.id}::uuid`;
        compteur += 1;
      }
      return etatDe(tx, userId, s, compteur);
    });
  },

  /** Ne plus suivre : idempotent ; le compteur ne baisse que si une ligne part. */
  async nePlusSuivre(db: PrismaClient, userId: string, ref: string): Promise<contrat.FollowState> {
    return db.$transaction(async (tx) => {
      const s = await viser(tx, ref);
      const partie = await tx.$queryRaw<{ ok: number }[]>`
        DELETE FROM follow
         WHERE follower_id = ${userId}::uuid AND followed_id = ${s.user_id}::uuid AND type = 'shop'
        RETURNING 1 AS ok`;
      let compteur = s.followers_count;
      if (partie.length > 0) {
        await tx.$executeRaw`
          UPDATE shop SET followers_count = GREATEST(0, followers_count - 1) WHERE id = ${s.id}::uuid`;
        compteur -= 1;
      }
      return etatDe(tx, userId, s, compteur);
    });
  },

  /** R-Q6 — couper (ou rétablir) les promotions d'UNE boutique, sans se désabonner. 404 si non suivie. */
  async regler(
    db: PrismaClient,
    userId: string,
    ref: string,
    prefs: contrat.FollowPrefs,
  ): Promise<contrat.FollowState> {
    return db.$transaction(async (tx) => {
      const s = await viser(tx, ref);
      const n = await tx.follow.updateMany({
        where: { followerId: userId, followedId: s.user_id, type: 'shop' },
        data: { promoNotifications: prefs.promoNotifications },
      });
      if (n.count === 0) throw erreurs.introuvable();
      return etatDe(tx, userId, s, s.followers_count);
    });
  },

  /** F7.15 — « Mes abonnements », du plus récent au plus ancien. */
  async lister(
    db: PrismaClient,
    userId: string,
    curseur: string | undefined,
    maintenant: Date = new Date(),
  ): Promise<contrat.FollowedShopPage> {
    const c = depuisCurseur(curseur);
    const apres =
      c && typeof c['t'] === 'string' && typeof c['i'] === 'string' && estUuid(c['i'])
        ? { t: new Date(c['t']), i: c['i'] }
        : null;
    const lot = await db.follow.findMany({
      where: {
        followerId: userId,
        type: 'shop',
        ...(apres
          ? {
              OR: [
                { createdAt: { lt: apres.t } },
                { createdAt: apres.t, followedId: { lt: apres.i } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { followedId: 'desc' }],
      take: TAILLE_PAGE + 1,
      select: { followedId: true, createdAt: true, promoNotifications: true },
    });
    const page = enPage(lot, TAILLE_PAGE, (f) => ({
      t: f.createdAt.toISOString(),
      i: f.followedId,
    }));
    const proprietaires = page.elements.map((f) => f.followedId);
    const boutiques = await db.shop.findMany({
      where: { userId: { in: proprietaires }, deletedAt: null },
      select: { ...SELECT_RESUME_BOUTIQUE, userId: true, followersCount: true },
    });
    const semaine = new Date(maintenant.getTime() - 7 * 24 * 3_600_000);
    const nouveautes = boutiques.length
      ? await db.article.groupBy({
          by: ['shopId'],
          where: {
            shopId: { in: boutiques.map((b) => b.id) },
            status: 'online',
            deletedAt: null,
            publishedAt: { gte: semaine },
          },
          _count: { _all: true },
        })
      : [];
    const parBoutique = new Map(nouveautes.map((n) => [n.shopId, n._count._all]));
    const parProprietaire = new Map(boutiques.map((b) => [b.userId, b]));
    return {
      elements: page.elements.flatMap((f) => {
        const b = parProprietaire.get(f.followedId);
        // Une boutique fermée depuis : la ligne reste, l'abonnement ne s'affiche plus.
        if (!b) return [];
        return [
          {
            boutique: resumeBoutique(b),
            followersCount: b.followersCount,
            promoNotifications: f.promoNotifications,
            since: f.createdAt.toISOString(),
            newArticles: parBoutique.get(b.id) ?? 0,
          },
        ];
      }),
      curseurSuivant: page.curseurSuivant,
    };
  },

  /**
   * F7.15 (R-Q3) — les abonnées de la boutique de la session : un prénom et
   * une date. Le `select` ne lit QUE le prénom : rien d'autre ne peut sortir.
   */
  async abonnes(
    db: PrismaClient,
    shopId: string,
    curseur: string | undefined,
    maintenant: Date = new Date(),
  ): Promise<contrat.Followers> {
    const s = await db.shop.findUniqueOrThrow({
      where: { id: shopId },
      select: { userId: true, followersCount: true },
    });
    const c = depuisCurseur(curseur);
    const apres =
      c && typeof c['t'] === 'string' && typeof c['i'] === 'string' && estUuid(c['i'])
        ? { t: new Date(c['t']), i: c['i'] }
        : null;
    const [lot, nouvelles] = await Promise.all([
      db.follow.findMany({
        where: {
          followedId: s.userId,
          type: 'shop',
          ...(apres
            ? {
                OR: [
                  { createdAt: { lt: apres.t } },
                  { createdAt: apres.t, followerId: { lt: apres.i } },
                ],
              }
            : {}),
        },
        orderBy: [{ createdAt: 'desc' }, { followerId: 'desc' }],
        take: TAILLE_PAGE + 1,
        select: { followerId: true, createdAt: true, follower: { select: { firstName: true } } },
      }),
      db.follow.count({
        where: {
          followedId: s.userId,
          type: 'shop',
          createdAt: { gte: new Date(maintenant.getTime() - 30 * 24 * 3_600_000) },
        },
      }),
    ]);
    const page = enPage(lot, TAILLE_PAGE, (f) => ({
      t: f.createdAt.toISOString(),
      i: f.followerId,
    }));
    return {
      count: Math.max(0, s.followersCount),
      new30d: nouvelles,
      elements: page.elements.map((f) => ({
        firstName: f.follower.firstName,
        since: f.createdAt.toISOString(),
      })),
      curseurSuivant: page.curseurSuivant,
    };
  },

  /**
   * F7.23 — prévient les abonnées d'un article : une nouveauté, ou une
   * promotion (seulement celles qui ne les ont pas coupées, R-Q6). Une
   * instruction par langue, `INSERT … SELECT` : mille abonnées ne font pas
   * mille allers-retours. Au plus une notification par boutique, par
   * abonnée et par type sur 24 h : une boutique qui publie trente pièces
   * n'envoie pas trente notifications. Rend le nombre de lignes écrites.
   */
  async prevenir(
    db: PrismaClient,
    shopId: string,
    quoi:
      | { readonly type: 'nouveaute'; readonly articleId: string }
      | { readonly type: 'promo'; readonly articleId: string },
  ): Promise<number> {
    const a = await db.article.findFirst({
      where: { id: quoi.articleId, shopId, status: 'online', deletedAt: null },
      select: {
        id: true,
        name: true,
        priceAriary: true,
        originalPriceAriary: true,
        shop: { select: { userId: true, name: true, slug: true } },
      },
    });
    if (!a) return 0;
    const type = quoi.type === 'nouveaute' ? 'abonnement.nouveaute' : 'abonnement.promo';
    const cle = quoi.type === 'nouveaute' ? 'follow_new' : 'follow_promo';
    const prix = formatBare(ariary(a.priceAriary));
    const percent =
      a.originalPriceAriary !== null
        ? Math.round(((a.originalPriceAriary - a.priceAriary) * 100) / a.originalPriceAriary)
        : 0;
    if (quoi.type === 'promo' && percent <= 0) return 0;
    return diffuser(db, {
      proprietaire: a.shop.userId,
      type,
      donnees: { articleId: a.id, shopSlug: a.shop.slug },
      seulementPromo: quoi.type === 'promo',
      textes: (langue) => ({
        titre: translate(`notification.${cle}.title`, langue, { shop: a.shop.name }),
        corps: translate(`notification.${cle}.body`, langue, {
          article: a.name,
          price: prix,
          percent: String(percent),
        }),
      }),
    });
  },

  /**
   * V2-10 (F7.23) — une promotion boutique démarre : « Miora : −20 % »,
   * « jusqu'au 12 décembre ». Même type que la promotion d'un article, donc
   * même plafond (une par boutique et par 24 h, R-U4) et même réglage R-Q6.
   * L'appui ouvre la vitrine. Rend le nombre de notifications écrites.
   */
  async prevenirPromotion(
    db: PrismaClient,
    shopId: string,
    p: {
      readonly id: string;
      readonly type: 'percentage' | 'amount' | 'free_shipping';
      readonly value: number;
      readonly endsAt: Date;
    },
  ): Promise<number> {
    const s = await db.shop.findFirst({
      where: { id: shopId, deletedAt: null },
      select: { userId: true, name: true, slug: true },
    });
    if (!s) return 0;
    return diffuser(db, {
      proprietaire: s.userId,
      type: TYPE_PROMO,
      donnees: { shopSlug: s.slug, promotionId: p.id },
      seulementPromo: true,
      textes: (langue) => ({
        titre: translate('notification.shop_promo.title', langue, {
          shop: s.name,
          offer: translate(`promotion.offer.${p.type}`, langue, {
            value: p.type === 'amount' ? formatBare(ariary(p.value)) : String(p.value),
          }),
        }),
        corps: translate('notification.shop_promo.body', langue, { date: date(p.endsAt, langue) }),
      }),
    });
  },

  /**
   * V2-4a (F2.2) — la boutique passe en direct : ses abonnées le savent, au
   * plus une fois par 24 h. L'appui sur la notification ouvre le direct.
   */
  async prevenirDirect(db: PrismaClient, shopId: string, liveStreamId: string): Promise<number> {
    const d = await db.liveStream.findFirst({
      where: { id: liveStreamId, shopId, status: { in: ['ongoing', 'paused'] } },
      select: { id: true, title: true, shop: { select: { userId: true, name: true } } },
    });
    if (!d) return 0;
    return diffuser(db, {
      proprietaire: d.shop.userId,
      type: 'abonnement.direct',
      donnees: { liveStreamId: d.id },
      seulementPromo: false,
      textes: (langue) => ({
        titre: translate('notification.follow_live.title', langue, { shop: d.shop.name }),
        corps: translate('notification.follow_live.body', langue, { title: d.title }),
      }),
    });
  },
};
