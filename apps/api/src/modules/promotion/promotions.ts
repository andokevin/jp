/**
 * V2-10 — la promotion boutique (F7.22, F7.8, F7.23, F7.26 ; R-U1 à R-U12)
 *
 * **La remise est posée sur l'article** pendant la période : `price_ariary`
 * prend le prix promotionnel, `original_price_ariary` le prix d'avant,
 * `promotion_id` dit qui l'a posé. Le prix affiché est donc partout le prix
 * payé (R-U2), sans que la recherche, le tri, le panier, le fil ou le direct
 * aient à le savoir. La livraison offerte ne touche aucun prix : le panier
 * la lit (`livraisonOfferte`).
 *
 * Ordre de vie d'une promotion :
 *   1. `creer` — valide, écrit la promotion (`scheduled`), puis `demarrer`
 *      si elle commence maintenant ;
 *   2. `demarrer` — sous verrou de la promotion : `active`, prix posés
 *      (`appliquer`), `notified_at` posé UNE fois (R-U3), puis les abonnées ;
 *   3. `balayer` (travailleur, chaque minute) — démarre les programmées
 *      dues, pose le prix des articles publiés depuis, termine les échues ;
 *   4. `terminer` — les prix posés par ELLE reviennent (R-U11).
 *
 * F7.26 (R-U7) — un article déjà en promotion garde la sienne, sauf si la
 * nouvelle est plus avantageuse ET que l'ancienne finit avant elle : à la fin
 * de la nouvelle, rien d'autre n'aurait dû durer.
 */
import { commissionOn, ariary, perMille } from '@jp/money';
import { promotion as contrat } from '@jp/contracts';
import { Prisma, type PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { estUuid } from '../../plateforme/uuid.js';
import { service as fidelite } from '../fidelite/index.js';
import { ERREURS } from './erreurs.js';

type Tx = Prisma.TransactionClient | PrismaClient;

const OPTIONS_TX = { maxWait: 10_000, timeout: 30_000 } as const;
/** Une boutique : dix promotions programmées ou en cours au plus. */
export const PROMOTIONS_MAX = 10;
/** Cinq minutes de grâce : l'horloge du téléphone dérive. */
const GRACE_MS = 5 * 60 * 1000;

/** Ce qui suffit à décrire un périmètre, avant ou après l'écriture. */
interface Perimetre {
  readonly shopId: string;
  readonly scope: contrat.PromotionScope;
  readonly categoryId: string | null;
  /** Une promotion écrite lit sa sélection en base ; un aperçu la passe. */
  readonly promotionId: string | null;
  readonly articleIds: readonly string[];
}

/** Les articles du périmètre (alias `a`) : en ligne ou masqués, non supprimés. */
function filtre(p: Perimetre): Prisma.Sql {
  const base = Prisma.sql`a.shop_id = ${p.shopId}::uuid
    AND a.status IN ('online', 'hidden') AND a.deleted_at IS NULL`;
  if (p.scope === 'category') {
    // La catégorie et toutes ses descendantes.
    return Prisma.sql`${base} AND a.category_id IN (
      WITH RECURSIVE c(id) AS (
        SELECT id FROM category WHERE id = ${p.categoryId}::uuid
        UNION ALL SELECT k.id FROM category k JOIN c ON k.parent_id = c.id)
      SELECT id FROM c)`;
  }
  if (p.scope === 'selection') {
    if (p.promotionId) {
      return Prisma.sql`${base} AND a.id IN (
        SELECT article_id FROM promotion_article WHERE promotion_id = ${p.promotionId}::uuid)`;
    }
    const ids = p.articleIds.length ? p.articleIds : ['00000000-0000-0000-0000-000000000000'];
    return Prisma.sql`${base} AND a.id = ANY(${ids}::uuid[])`;
  }
  return base;
}

/** Le prix d'avant toute promotion. */
const BASE = Prisma.sql`COALESCE(a.original_price_ariary, a.price_ariary)`;

/** `prixPromo` du contrat, en SQL : le pourcentage arrondi en faveur de l'acheteuse. */
function nouveauPrix(type: contrat.PromotionType, valeur: number): Prisma.Sql {
  return type === 'percentage'
    ? Prisma.sql`(${BASE} - (${BASE} * ${valeur} + 99) / 100)`
    : Prisma.sql`(${BASE} - ${valeur})`;
}

/**
 * F7.26 — l'article prend-il le prix de la promotion ? Prix valable, et :
 * hors promotion, ou déjà le sien, ou une promotion moins avantageuse qui
 * finit avant celle-ci.
 */
function prend(
  type: contrat.PromotionType,
  valeur: number,
  promotionId: string | null,
  fin: Date,
): Prisma.Sql {
  const n = nouveauPrix(type, valeur);
  const sienne = promotionId
    ? Prisma.sql`a.promotion_id = ${promotionId}::uuid`
    : Prisma.sql`false`;
  return Prisma.sql`${n} >= 100 AND ${n} < ${BASE} AND (
    a.original_price_ariary IS NULL OR ${sienne}
    OR (${n} < a.price_ariary AND a.promo_ends_at <= ${fin}))`;
}

interface LignePromotion {
  readonly id: string;
  readonly shop_id: string;
  readonly type: contrat.PromotionType;
  readonly value: number;
  readonly min_order_ariary: number | null;
  readonly scope: contrat.PromotionScope;
  readonly category_id: string | null;
  readonly starts_at: Date;
  readonly ends_at: Date;
  readonly status: 'draft' | contrat.PromotionStatus;
  readonly notify_followers: boolean;
  readonly notified_at: Date | null;
  /** V2-12 — `everyone`, `loyalty_tier` (F7.24) ou `named_customers` (un code, F7.9). */
  readonly audience: string;
  readonly min_tier_id: string | null;
}

const perimetreDe = (p: LignePromotion): Perimetre => ({
  shopId: p.shop_id,
  scope: p.scope,
  categoryId: p.category_id,
  promotionId: p.id,
  articleIds: [],
});

/** Pose le prix de la promotion sur les articles qui le prennent. Rend leur nombre. */
async function appliquer(tx: Tx, p: LignePromotion): Promise<number> {
  // Une offre réservée (palier, code) ne se pose jamais : son prix dépend de qui regarde.
  if (p.type === 'free_shipping' || p.audience !== 'everyone') return 0;
  const n = nouveauPrix(p.type, p.value);
  return tx.$executeRaw`
    UPDATE article a
       SET original_price_ariary = ${BASE},
           price_ariary = ${n},
           promo_ends_at = ${p.ends_at},
           promotion_id = ${p.id}::uuid,
           updated_at = now()
     WHERE ${filtre(perimetreDe(p))}
       AND ${prend(p.type, p.value, p.id, p.ends_at)}
       AND a.promotion_id IS DISTINCT FROM ${p.id}::uuid`;
}

/** R-U11 — les prix posés par cette promotion reviennent ; elle passe `vers`. */
async function terminer(tx: Tx, id: string, vers: 'ended' | 'cancelled'): Promise<void> {
  await tx.$executeRaw`
    UPDATE article
       SET price_ariary = original_price_ariary,
           original_price_ariary = NULL,
           promo_ends_at = NULL,
           promotion_id = NULL,
           updated_at = now()
     WHERE promotion_id = ${id}::uuid`;
  await tx.$executeRaw`
    UPDATE promotion SET status = ${vers}::promotion_status, updated_at = now()
     WHERE id = ${id}::uuid AND status IN ('scheduled', 'active')`;
}

async function verrouiller(tx: Tx, id: string): Promise<LignePromotion | null> {
  const [p] = await tx.$queryRaw<LignePromotion[]>`
    SELECT id, shop_id, type, value, min_order_ariary, scope, category_id, starts_at,
           ends_at, status, notify_followers, notified_at, audience::text AS audience, min_tier_id
      FROM promotion WHERE id = ${id}::uuid FOR UPDATE`;
  return p ?? null;
}

/**
 * Démarre une promotion programmée due (ou rattrape les articles publiés
 * depuis, si elle est déjà active). R-U3 : `notified_at` est posé sous le
 * verrou, une seule fois — un planificateur en retard ne renotifie jamais.
 * Rend la promotion à annoncer, ou `null`.
 */
async function demarrer(
  db: PrismaClient,
  id: string,
  maintenant: Date,
): Promise<LignePromotion | null> {
  return db.$transaction(async (tx) => {
    const p = await verrouiller(tx, id);
    if (!p || (p.status !== 'scheduled' && p.status !== 'active')) return null;
    if (p.starts_at.getTime() > maintenant.getTime()) return null;
    if (p.ends_at.getTime() <= maintenant.getTime()) {
      await terminer(tx, p.id, 'ended');
      return null;
    }
    if (p.status === 'scheduled') {
      await tx.$executeRaw`
        UPDATE promotion SET status = 'active', updated_at = now() WHERE id = ${p.id}::uuid`;
    }
    await appliquer(tx, p);
    if (!p.notify_followers || p.notified_at !== null) return null;
    await tx.$executeRaw`
      UPDATE promotion SET notified_at = ${maintenant} WHERE id = ${p.id}::uuid`;
    return p;
  }, OPTIONS_TX);
}

/** F7.23 — après la transaction : un échec ici ne défait pas la promotion. */
async function annoncer(db: PrismaClient, p: LignePromotion | null): Promise<void> {
  if (!p) return;
  if (p.audience === 'loyalty_tier') {
    // F7.24 — seules les clientes du palier (et des suivants), nommément.
    await fidelite.offres
      .prevenirOffre(db, p.id)
      .catch((e: unknown) => console.warn('[promotion] clientes non prévenues', e));
    return;
  }
  await fidelite.abonnes
    .prevenirPromotion(db, p.shop_id, {
      id: p.id,
      type: p.type,
      value: p.value,
      endsAt: p.ends_at,
    })
    .catch((e: unknown) => console.warn('[promotion] abonnées non prévenues', e));
}

/** Valide la saisie ; une sélection et une catégorie doivent exister (et être à la boutique). */
async function valider(
  db: Tx,
  shopId: string,
  s: contrat.PromotionCreate,
  maintenant: Date,
): Promise<void> {
  const probleme = contrat.problemePromotion(s, maintenant);
  if (probleme) throw erreurs.requeteInvalide({ promotion: probleme });
  if (s.scope === 'category') {
    const c = s.categoryId ? await db.category.count({ where: { id: s.categoryId } }) : 0;
    if (c === 0) throw erreurs.requeteInvalide({ categoryId: 'perimetre_incomplet' });
  }
  if (s.scope === 'selection') {
    const ids = [...new Set(s.articleIds)];
    const n = await db.article.count({ where: { id: { in: ids }, shopId, deletedAt: null } });
    if (n !== ids.length) throw erreurs.requeteInvalide({ articleIds: 'perimetre_incomplet' });
  }
  if (s.minTierId) {
    // F7.24 — un palier de MA boutique, fidélisation active.
    const t = await db.loyaltyTier.findFirst({
      where: { id: s.minTierId, shopId, shop: { loyaltyEnabled: true } },
      select: { id: true },
    });
    if (!t) throw erreurs.requeteInvalide({ minTierId: 'palier_inconnu' });
  }
}

/** La vue d'une promotion, avec ses résultats (F7.23). */
async function vue(db: Tx, p: LignePromotion): Promise<contrat.Promotion> {
  const [r] = await db.$queryRaw<
    {
      articles: number;
      notified: number;
      opened: number;
      orders: number;
      sales: number;
    }[]
  >`
    SELECT
      (SELECT count(*)::int FROM article WHERE promotion_id = ${p.id}::uuid) AS articles,
      (SELECT count(*)::int FROM notification
        WHERE type IN ('abonnement.promo', 'fidelite.offre')
          AND data->>'promotionId' = ${p.id}) AS notified,
      (SELECT count(*)::int FROM notification
        WHERE type IN ('abonnement.promo', 'fidelite.offre')
          AND data->>'promotionId' = ${p.id} AND read_at IS NOT NULL) AS opened,
      (SELECT count(DISTINCT l.order_id)::int FROM order_line l JOIN sales_order o ON o.id = l.order_id
        WHERE l.promotion_id = ${p.id}::uuid
          AND o.status NOT IN ('draft', 'awaiting_payment', 'cancelled', 'refunded')) AS orders,
      (SELECT COALESCE(sum(l.unit_price * l.quantity), 0)::int FROM order_line l
         JOIN sales_order o ON o.id = l.order_id
        WHERE l.promotion_id = ${p.id}::uuid
          AND o.status NOT IN ('draft', 'awaiting_payment', 'cancelled', 'refunded')) AS sales`;
  return {
    id: p.id,
    type: p.type,
    value: p.value,
    minOrderAriary: p.min_order_ariary,
    scope: p.scope,
    categoryId: p.category_id,
    startsAt: p.starts_at.toISOString(),
    endsAt: p.ends_at.toISOString(),
    status: p.status === 'draft' ? 'scheduled' : p.status,
    notifyFollowers: p.notify_followers,
    minTier: p.min_tier_id
      ? await db.loyaltyTier.findUnique({
          where: { id: p.min_tier_id },
          select: { id: true, name: true },
        })
      : null,
    articleCount: r?.articles ?? 0,
    results: {
      notified: r?.notified ?? 0,
      opened: r?.opened ?? 0,
      orders: r?.orders ?? 0,
      salesAriary: r?.sales ?? 0,
    },
  };
}

async function lireUne(db: Tx, shopId: string, id: string): Promise<LignePromotion> {
  if (!estUuid(id)) throw erreurs.introuvable();
  const [p] = await db.$queryRaw<LignePromotion[]>`
    SELECT id, shop_id, type, value, min_order_ariary, scope, category_id, starts_at,
           ends_at, status, notify_followers, notified_at, audience::text AS audience, min_tier_id
      FROM promotion WHERE id = ${id}::uuid AND shop_id = ${shopId}::uuid`;
  if (!p) throw erreurs.introuvable();
  return p;
}

export const promotions = {
  /**
   * `POST /boutique/promotions/apercu` — R-U10 : le net sur l'article le
   * plus cher du périmètre, et ce qui ne bougera pas (F7.26). N'écrit rien.
   */
  async apercu(
    db: PrismaClient,
    shopId: string,
    s: contrat.PromotionCreate,
    maintenant = new Date(),
  ): Promise<contrat.PromotionPreview> {
    // L'aperçu sert justement à décider : la confirmation R-U12 n'y est pas exigée.
    await valider(db, shopId, { ...s, confirmHighDiscount: true }, maintenant);
    const fin = new Date(s.endsAt);
    const perimetre: Perimetre = {
      shopId,
      scope: s.scope,
      categoryId: s.categoryId,
      promotionId: null,
      articleIds: s.articleIds,
    };
    const [boutique] = await db.$queryRaw<{ followers: number }[]>`
      SELECT count(*)::int AS followers
        FROM follow f JOIN shop s ON s.user_id = f.followed_id
       WHERE s.id = ${shopId}::uuid AND f.type = 'shop' AND f.promo_notifications`;
    const taux = await fidelite.parrainage.tauxBoutique(db, shopId, maintenant);
    // F7.24 — une offre de palier prévient les clientes éligibles, pas les abonnées.
    const prevenues = s.minTierId
      ? await fidelite.offres.eligibles(db, shopId, s.minTierId)
      : (boutique?.followers ?? 0);
    const commun = {
      followers: s.notifyFollowers ? prevenues : 0,
      commissionPerMille: taux,
    };
    if (s.type === 'free_shipping') {
      const [c] = await db.$queryRaw<{ n: number }[]>`
        SELECT count(*)::int AS n FROM article a WHERE ${filtre(perimetre)}`;
      return {
        ...commun,
        example: null,
        articleCount: c?.n ?? 0,
        betterPromoCount: 0,
        tooLowCount: 0,
      };
    }
    const n = nouveauPrix(s.type, s.value);
    const [c] = await db.$queryRaw<{ total: number; trop_bas: number; prennent: number }[]>`
      SELECT count(*)::int AS total,
             count(*) FILTER (WHERE ${n} < 100)::int AS trop_bas,
             count(*) FILTER (WHERE ${prend(s.type, s.value, null, fin)})::int AS prennent
        FROM article a WHERE ${filtre(perimetre)}`;
    const [ex] = await db.$queryRaw<{ name: string; base: number }[]>`
      SELECT a.name, ${BASE} AS base FROM article a
       WHERE ${filtre(perimetre)} AND ${prend(s.type, s.value, null, fin)}
       ORDER BY ${BASE} DESC, a.id LIMIT 1`;
    let example: contrat.PromotionExample | null = null;
    if (ex) {
      const nouveau = contrat.prixPromo(ex.base, s.type, s.value) ?? ex.base;
      const commission = commissionOn(ariary(nouveau), perMille(taux)) as number;
      example = {
        name: ex.name,
        priceAriary: ex.base,
        newPriceAriary: nouveau,
        commissionAriary: commission,
        netAriary: nouveau - commission,
      };
    }
    const total = c?.total ?? 0;
    const tropBas = c?.trop_bas ?? 0;
    const prennent = c?.prennent ?? 0;
    return {
      ...commun,
      example,
      articleCount: total,
      tooLowCount: tropBas,
      betterPromoCount: Math.max(0, total - tropBas - prennent),
    };
  },

  /** `POST /boutique/promotions` — écrite, puis démarrée si elle commence maintenant. */
  async creer(
    db: PrismaClient,
    shopId: string,
    s: contrat.PromotionCreate,
    maintenant = new Date(),
  ): Promise<contrat.Promotion> {
    await valider(db, shopId, s, maintenant);
    const debut =
      s.startsAt && new Date(s.startsAt).getTime() > maintenant.getTime() + GRACE_MS
        ? new Date(s.startsAt)
        : maintenant;
    const id = await db.$transaction(async (tx) => {
      // Le plafond se compte sous le verrou de la boutique : deux créations
      // simultanées ne passent pas à onze.
      await tx.$queryRaw`SELECT id FROM shop WHERE id = ${shopId}::uuid FOR UPDATE`;
      // Les codes personnels (F7.9) ne comptent pas : ce sont des gestes, pas des promotions.
      const enCours = await tx.promotion.count({
        where: {
          shopId,
          status: { in: ['scheduled', 'active'] },
          audience: { not: 'named_customers' },
        },
      });
      if (enCours >= PROMOTIONS_MAX) throw ERREURS.PROMOTIONS_TROP();
      const p = await tx.promotion.create({
        data: {
          shopId,
          type: s.type,
          value: s.type === 'free_shipping' ? 0 : s.value,
          minOrderAriary: s.type === 'free_shipping' ? s.minOrderAriary : null,
          scope: s.scope,
          categoryId: s.scope === 'category' ? s.categoryId : null,
          audience: s.minTierId ? 'loyalty_tier' : 'everyone',
          minTierId: s.minTierId,
          startsAt: debut,
          endsAt: new Date(s.endsAt),
          status: 'scheduled',
          notifyFollowers: s.notifyFollowers,
        },
        select: { id: true },
      });
      if (s.scope === 'selection') {
        await tx.promotionArticle.createMany({
          data: [...new Set(s.articleIds)].map((articleId) => ({ promotionId: p.id, articleId })),
        });
      }
      return p.id;
    }, OPTIONS_TX);
    await annoncer(db, await demarrer(db, id, maintenant));
    return vue(db, await lireUne(db, shopId, id));
  },

  /** `GET /boutique/promotions` — en cours et programmées d'abord, puis les dernières finies. */
  async lister(db: PrismaClient, shopId: string): Promise<contrat.PromotionList> {
    const lignes = await db.$queryRaw<LignePromotion[]>`
      SELECT id, shop_id, type, value, min_order_ariary, scope, category_id, starts_at,
             ends_at, status, notify_followers, notified_at, audience::text AS audience, min_tier_id
        FROM promotion
       WHERE shop_id = ${shopId}::uuid AND status <> 'draft' AND audience <> 'named_customers'
       ORDER BY (status IN ('scheduled', 'active')) DESC, starts_at DESC
       LIMIT 30`;
    return { elements: await Promise.all(lignes.map((p) => vue(db, p))) };
  },

  /** `GET /boutique/promotions/:id`. */
  async lire(db: PrismaClient, shopId: string, id: string): Promise<contrat.Promotion> {
    return vue(db, await lireUne(db, shopId, id));
  },

  /**
   * `POST /boutique/promotions/:id/arret` — arrêtée (en cours) ou annulée
   * (programmée) ; les prix reviennent. Déjà finie : rendue telle quelle.
   */
  async arreter(db: PrismaClient, shopId: string, id: string): Promise<contrat.Promotion> {
    await lireUne(db, shopId, id);
    await db.$transaction(async (tx) => {
      const p = await verrouiller(tx, id);
      if (!p) return;
      if (p.status === 'active') await terminer(tx, id, 'ended');
      else if (p.status === 'scheduled') await terminer(tx, id, 'cancelled');
    }, OPTIONS_TX);
    return vue(db, await lireUne(db, shopId, id));
  },

  /**
   * Le travailleur `fin-promotions`, chaque minute : les programmées dues
   * démarrent, les actives rattrapent leurs articles, les échues finissent.
   */
  async balayer(
    db: PrismaClient,
    maintenant = new Date(),
  ): Promise<{ readonly demarrees: number; readonly terminees: number }> {
    const echues = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM promotion WHERE status = 'active' AND ends_at <= ${maintenant}`;
    for (const e of echues) {
      await db.$transaction(async (tx) => {
        const p = await verrouiller(tx, e.id);
        if (p?.status === 'active') await terminer(tx, p.id, 'ended');
      }, OPTIONS_TX);
    }
    // Une programmée dont la fin est déjà passée (planificateur arrêté) finit sans démarrer.
    const aLancer = await db.$queryRaw<{ id: string; status: string }[]>`
      SELECT id, status::text FROM promotion
       WHERE (status = 'scheduled' AND starts_at <= ${maintenant})
          OR (status = 'active' AND type <> 'free_shipping' AND audience = 'everyone')`;
    let demarrees = 0;
    for (const p of aLancer) {
      const annonce = await demarrer(db, p.id, maintenant);
      if (p.status === 'scheduled') demarrees += 1;
      await annoncer(db, annonce);
    }
    return { demarrees, terminees: echues.length };
  },

  /**
   * Le panier (F3.2) — la livraison offerte en cours de chaque boutique :
   * le plus petit minimum (0 sans minimum). Absente : pas d'offre.
   */
  async livraisonOfferte(
    db: Tx,
    shopIds: readonly string[],
    maintenant = new Date(),
  ): Promise<ReadonlyMap<string, number>> {
    if (shopIds.length === 0) return new Map();
    const lignes = await db.$queryRaw<{ shop_id: string; minimum: number }[]>`
      SELECT shop_id, min(COALESCE(min_order_ariary, 0))::int AS minimum
        FROM promotion
       WHERE shop_id = ANY(${[...shopIds]}::uuid[]) AND type = 'free_shipping' AND audience = 'everyone'
         AND status = 'active' AND starts_at <= ${maintenant} AND ends_at > ${maintenant}
       GROUP BY shop_id`;
    return new Map(lignes.map((l) => [l.shop_id, l.minimum]));
  },
};
