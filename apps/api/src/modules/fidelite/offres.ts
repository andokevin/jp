/**
 * V2-12 — les offres réservées à un palier (F7.24) et les codes personnels
 * (F7.9). Ici plutôt que dans `promotion` : la fiche (catalogue) et la
 * commande en ont besoin, et `promotion` dépend déjà du catalogue.
 *
 * Une offre de palier n'est **jamais posée sur l'article** : son prix dépend
 * de qui regarde. Elle se calcule à la lecture (fiche, panier) et se fige à
 * la commande, palier relu côté serveur (R-U5). Une seule remise par ligne
 * (R-U7) : la commande garde la meilleure entre l'offre de palier (payée par
 * la boutique) et la réduction de parrainage (payée par JP).
 *
 * Le code personnel est une promotion `named_customers` avec un bénéficiaire
 * (`promotion_beneficiary`) : nominatif, à usage unique, posé tout seul sur
 * la prochaine commande ; il revient si elle est annulée (R-U6), comme le
 * bon de parrainage — sa disponibilité se lit au statut de la commande.
 */
import { randomInt } from 'node:crypto';
import type { loyalty as contrat } from '@jp/contracts';
import { promotion as contratPromo, referral } from '@jp/contracts';
import { date, translate, type Language } from '@jp/i18n';
import { ariary, formatBare } from '@jp/money';
import type { Prisma } from '../../genere/prisma/client.js';
import { type PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { estUuid } from '../../plateforme/uuid.js';
import { langueDe, rangPalier, visible } from './rang.js';

type Tx = Prisma.TransactionClient | PrismaClient;

const JOUR_MS = 86_400_000;
const LANGUES: readonly Language[] = ['mg', 'fr', 'en'];
/** Une commande « engagée » : ni annulée, ni remboursée. */
const ANNULEES = ['cancelled', 'refunded'] as const;

/** Une offre de palier en cours, avec ce qu'elle couvre. */
export interface OffrePalier {
  readonly id: string;
  readonly type: 'percentage' | 'amount';
  readonly value: number;
  readonly scope: 'shop' | 'category' | 'selection';
  readonly rang: number;
  readonly palier: string;
  readonly fin: Date;
  /** Catégorie et descendantes, ou articles choisis ; vides pour toute la boutique. */
  readonly categories: ReadonlySet<string>;
  readonly articles: ReadonlySet<string>;
}

/** Les offres de palier en cours d'une boutique, du palier le plus bas au plus haut. */
async function offresEnCours(tx: Tx, shopId: string, maintenant: Date): Promise<OffrePalier[]> {
  const lignes = await tx.$queryRaw<
    {
      id: string;
      type: 'percentage' | 'amount';
      value: number;
      scope: 'shop' | 'category' | 'selection';
      category_id: string | null;
      rang: number;
      palier: string;
      ends_at: Date;
    }[]
  >`
    SELECT p.id, p.type::text AS type, p.value, p.scope::text AS scope, p.category_id,
           t.rank_order AS rang, t.name AS palier, p.ends_at
      FROM promotion p JOIN loyalty_tier t ON t.id = p.min_tier_id
     WHERE p.shop_id = ${shopId}::uuid AND p.audience = 'loyalty_tier' AND p.status = 'active'
       AND p.starts_at <= ${maintenant} AND p.ends_at > ${maintenant}
       AND p.type IN ('percentage', 'amount')
     ORDER BY t.rank_order, p.ends_at`;
  const offres: OffrePalier[] = [];
  for (const l of lignes) {
    let categories: string[] = [];
    let articles: string[] = [];
    if (l.scope === 'category' && l.category_id) {
      const c = await tx.$queryRaw<{ id: string }[]>`
        WITH RECURSIVE c(id) AS (
          SELECT id FROM category WHERE id = ${l.category_id}::uuid
          UNION ALL SELECT k.id FROM category k JOIN c ON k.parent_id = c.id)
        SELECT id FROM c`;
      categories = c.map((x) => x.id);
    }
    if (l.scope === 'selection') {
      const a = await tx.promotionArticle.findMany({
        where: { promotionId: l.id },
        select: { articleId: true },
      });
      articles = a.map((x) => x.articleId);
    }
    offres.push({
      id: l.id,
      type: l.type,
      value: l.value,
      scope: l.scope,
      rang: l.rang,
      palier: l.palier,
      fin: l.ends_at,
      categories: new Set(categories),
      articles: new Set(articles),
    });
  }
  return offres;
}

const couvre = (o: OffrePalier, a: { readonly id: string; readonly categoryId: string | null }) =>
  o.scope === 'shop' ||
  (o.scope === 'category' && a.categoryId !== null && o.categories.has(a.categoryId)) ||
  (o.scope === 'selection' && o.articles.has(a.id));

/** Le prix d'une offre sur un article : depuis le prix d'avant toute promotion. */
const prixOffre = (o: OffrePalier, prixAffiche: number, prixAvant: number | null) =>
  contratPromo.prixPromo(prixAvant ?? prixAffiche, o.type, o.value);

/** Une ligne de commande ou de panier, telle que l'offre la lit. */
export interface LigneOffre {
  readonly cle: string;
  readonly articleId: string;
  readonly categoryId: string | null;
  readonly quantite: number;
  readonly prixUnitaire: number;
  readonly prixAvant: number | null;
}

export interface RemisesPalier {
  /** Par ligne : ce que l'offre retire EN PLUS du prix affiché, et laquelle. */
  readonly remises: ReadonlyMap<string, { readonly montant: number; readonly promotionId: string }>;
  readonly total: number;
  /** Le palier de l'offre retenue (« Offre clientes Or »). */
  readonly palier: string | null;
}

/** Le plus ancien code utilisable d'une cliente chez une boutique. */
export interface CodeLibre {
  readonly promotionId: string;
  readonly code: string;
  readonly amount: number;
}

function nouveauCode(): string {
  let s = 'JC';
  for (let i = 0; i < 6; i += 1) {
    s += referral.ALPHABET_PARRAINAGE[randomInt(referral.ALPHABET_PARRAINAGE.length)];
  }
  return s;
}

const offreTexte = (langue: Language, type: 'percentage' | 'amount', value: number) =>
  translate(`promotion.offer.${type}`, langue, {
    value: type === 'amount' ? formatBare(ariary(value)) : String(value),
  });

export const offres = {
  /**
   * R-U5 — les remises de palier d'une commande (ou d'un panier), palier
   * relu maintenant. Une boutique qui ne classe pas (R-R6) n'en donne aucune.
   */
  async pourLignes(
    tx: Tx,
    userId: string,
    shopId: string,
    lignes: readonly LigneOffre[],
    maintenant: Date,
  ): Promise<RemisesPalier> {
    const vide: RemisesPalier = { remises: new Map(), total: 0, palier: null };
    const rang = await rangPalier(tx, shopId, userId);
    if (rang === 0) return vide;
    const eligibles = (await offresEnCours(tx, shopId, maintenant)).filter((o) => o.rang <= rang);
    if (eligibles.length === 0) return vide;
    const remises = new Map<string, { montant: number; promotionId: string }>();
    let total = 0;
    let palier: string | null = null;
    for (const l of lignes) {
      let meilleure: { montant: number; promotionId: string; palier: string } | null = null;
      for (const o of eligibles) {
        if (!couvre(o, { id: l.articleId, categoryId: l.categoryId })) continue;
        const p = prixOffre(o, l.prixUnitaire, l.prixAvant);
        if (p === null || p >= l.prixUnitaire) continue;
        const montant = (l.prixUnitaire - p) * l.quantite;
        if (!meilleure || montant > meilleure.montant) {
          meilleure = { montant, promotionId: o.id, palier: o.palier };
        }
      }
      if (meilleure) {
        remises.set(l.cle, { montant: meilleure.montant, promotionId: meilleure.promotionId });
        total += meilleure.montant;
        palier = meilleure.palier;
      }
    }
    return { remises, total, palier };
  },

  /**
   * F7.24 — l'offre de palier d'un article, pour la fiche. Une offre à
   * laquelle la personne a droit donne SON prix ; sinon la plus accessible
   * se montre grisée (« réservée aux clientes Or »). `null` : aucune, ou la
   * boutique ne classe pas.
   */
  async pourArticle(
    db: Tx,
    viewerId: string | null,
    a: {
      readonly id: string;
      readonly shopId: string;
      readonly categoryId: string | null;
      readonly priceAriary: number;
      readonly originalPriceAriary: number | null;
    },
    maintenant = new Date(),
  ): Promise<{ priceAriary: number; tierName: string; eligible: boolean } | null> {
    if (!(await visible(db, a.shopId))) return null;
    const toutes = (await offresEnCours(db, a.shopId, maintenant)).filter((o) => couvre(o, a));
    if (toutes.length === 0) return null;
    const rang = await rangPalier(db, a.shopId, viewerId);
    const prix = (o: OffrePalier) => prixOffre(o, a.priceAriary, a.originalPriceAriary);
    const utiles = toutes.filter((o) => {
      const p = prix(o);
      return p !== null && p < a.priceAriary;
    });
    const miennes = utiles.filter((o) => o.rang <= rang);
    if (miennes.length > 0) {
      const best = miennes.reduce((x, y) =>
        (prix(y) ?? Infinity) < (prix(x) ?? Infinity) ? y : x,
      );
      return { priceAriary: prix(best)!, tierName: best.palier, eligible: true };
    }
    const proche = utiles[0];
    return proche ? { priceAriary: prix(proche)!, tierName: proche.palier, eligible: false } : null;
  },

  /** La vitrine (F7.19, F7.24) — les offres de palier en cours, miennes ou à gagner. */
  async pourVitrine(
    db: Tx,
    shopId: string,
    viewerId: string | null,
    maintenant = new Date(),
  ): Promise<contrat.TierOffer[]> {
    if (!(await visible(db, shopId))) return [];
    const rang = await rangPalier(db, shopId, viewerId);
    return (await offresEnCours(db, shopId, maintenant)).map((o) => ({
      type: o.type,
      value: o.value,
      scope: o.scope,
      tierName: o.palier,
      tierRank: o.rang,
      eligible: o.rang <= rang,
      endsAt: o.fin.toISOString(),
    }));
  },

  /**
   * F7.9 — le plus ancien code utilisable de la cliente chez la boutique :
   * non expiré, libre ou posé sur une commande annulée (R-U6), ou sur une
   * commande en attente qui va être remplacée (`exclues`).
   */
  async codeLibre(
    tx: Tx,
    userId: string,
    shopId: string,
    exclues: readonly string[],
    maintenant: Date,
  ): Promise<CodeLibre | null> {
    const [c] = await tx.$queryRaw<{ promotion_id: string; code: string; amount: number }[]>`
      SELECT b.promotion_id, b.personal_code AS code, p.value AS amount
        FROM promotion_beneficiary b JOIN promotion p ON p.id = b.promotion_id
        LEFT JOIN sales_order o ON o.id = b.order_id
       WHERE b.user_id = ${userId}::uuid AND p.shop_id = ${shopId}::uuid
         AND p.audience = 'named_customers' AND p.status = 'active' AND p.ends_at > ${maintenant}
         AND (b.order_id IS NULL OR o.status IN ('cancelled', 'refunded')
              OR b.order_id = ANY(${[...exclues, '00000000-0000-0000-0000-000000000000']}::uuid[]))
       ORDER BY p.ends_at, b.personal_code
       LIMIT 1`;
    return c ? { promotionId: c.promotion_id, code: c.code, amount: c.amount } : null;
  },

  /** Pose le code sur la commande créée (il revient si elle est annulée). */
  async poserCode(
    tx: Prisma.TransactionClient,
    promotionId: string,
    userId: string,
    orderId: string,
    maintenant: Date,
  ) {
    await tx.promotionBeneficiary.update({
      where: { promotionId_userId: { promotionId, userId } },
      data: { orderId, usedAt: maintenant },
    });
  },

  /** Les codes d'une cliente chez une boutique, avec leur statut (fiche, vitrine). */
  async codesDe(
    db: Tx,
    userId: string,
    shopId: string,
    maintenant = new Date(),
  ): Promise<contrat.PersonalCode[]> {
    const lignes = await db.$queryRaw<
      { code: string; amount: number; ends_at: Date; order_status: string | null }[]
    >`
      SELECT b.personal_code AS code, p.value AS amount, p.ends_at, o.status::text AS order_status
        FROM promotion_beneficiary b JOIN promotion p ON p.id = b.promotion_id
        LEFT JOIN sales_order o ON o.id = b.order_id
       WHERE b.user_id = ${userId}::uuid AND p.shop_id = ${shopId}::uuid
         AND p.audience = 'named_customers'
       ORDER BY p.created_at DESC LIMIT 20`;
    return lignes.map((l) => {
      const pose =
        l.order_status !== null && !(ANNULEES as readonly string[]).includes(l.order_status);
      const status: contrat.CodeStatus = pose
        ? l.order_status === 'awaiting_payment'
          ? 'reserve'
          : 'utilise'
        : l.ends_at.getTime() <= maintenant.getTime()
          ? 'expire'
          : 'disponible';
      return { code: l.code, amountAriary: l.amount, expiresAt: l.ends_at.toISOString(), status };
    });
  },

  /**
   * `POST /boutique/clientes/:id/codes` — F7.9 : un code à usage unique pour
   * une de MES clientes, et sa notification personnelle.
   */
  async envoyerCode(
    db: PrismaClient,
    shopId: string,
    userId: string,
    saisie: contrat.CodeSend,
    maintenant = new Date(),
  ): Promise<contrat.PersonalCode> {
    if (!estUuid(userId)) throw erreurs.introuvable();
    const cliente = await db.customerRank.count({ where: { shopId, userId } });
    if (cliente === 0) throw erreurs.introuvable();
    const fin = new Date(maintenant.getTime() + saisie.days * JOUR_MS);
    let code = '';
    for (let essai = 0; essai < 5 && !code; essai += 1) {
      const tire = nouveauCode();
      try {
        await db.$transaction(async (tx) => {
          const p = await tx.promotion.create({
            data: {
              shopId,
              type: 'amount',
              value: saisie.amountAriary,
              scope: 'shop',
              audience: 'named_customers',
              startsAt: maintenant,
              endsAt: fin,
              status: 'active',
              notifyFollowers: false,
              notifiedAt: maintenant,
            },
            select: { id: true },
          });
          await tx.promotionBeneficiary.create({
            data: { promotionId: p.id, userId, personalCode: tire },
          });
        });
        code = tire;
      } catch (e) {
        // Un code déjà tiré (P2002) : un autre tirage.
        if ((e as { code?: string }).code !== 'P2002') throw e;
      }
    }
    if (!code) throw new Error('Aucun code personnel libre après cinq tirages.');
    const s = await db.shop.findUniqueOrThrow({
      where: { id: shopId },
      select: { name: true, slug: true },
    });
    const langue = await langueDe(db, userId);
    await db.notification.create({
      data: {
        recipientId: userId,
        type: 'fidelite.code',
        channel: 'in_app',
        title: translate('notification.personal_code.title', langue, {
          shop: s.name,
          amount: formatBare(ariary(saisie.amountAriary)),
        }),
        body: translate('notification.personal_code.body', langue, {
          code,
          date: date(fin, langue),
        }),
        data: { shopSlug: s.slug, code },
      },
    });
    return {
      code,
      amountAriary: saisie.amountAriary,
      expiresAt: fin.toISOString(),
      status: 'disponible',
    };
  },

  /**
   * F7.24 — une offre de palier démarre : seules les clientes éligibles
   * sont prévenues, nommément (« Offre réservée aux clientes Or de Miora »).
   * Une instruction par langue. Rend le nombre de notifications.
   */
  async prevenirOffre(db: PrismaClient, promotionId: string): Promise<number> {
    const [p] = await db.$queryRaw<
      {
        shop_id: string;
        shop: string;
        slug: string;
        type: 'percentage' | 'amount';
        value: number;
        rang: number;
        palier: string;
        ends_at: Date;
      }[]
    >`
      SELECT p.shop_id, s.name AS shop, s.slug, p.type::text AS type, p.value,
             t.rank_order AS rang, t.name AS palier, p.ends_at
        FROM promotion p JOIN shop s ON s.id = p.shop_id
        JOIN loyalty_tier t ON t.id = p.min_tier_id
       WHERE p.id = ${promotionId}::uuid AND p.audience = 'loyalty_tier'`;
    if (!p || !(await visible(db, p.shop_id))) return 0;
    const donnees = JSON.stringify({ shopSlug: p.slug, promotionId });
    let n = 0;
    for (const langue of LANGUES) {
      const titre = translate('notification.tier_offer.title', langue, {
        tier: p.palier,
        shop: p.shop,
      });
      const corps = translate('notification.tier_offer.body', langue, {
        offer: offreTexte(langue, p.type, p.value),
        date: date(p.ends_at, langue),
      });
      n += await db.$executeRaw`
        INSERT INTO notification (id, recipient_id, type, channel, status, title, body, data)
        SELECT gen_random_uuid(), r.user_id, 'fidelite.offre', 'in_app', 'pending',
               ${titre}, ${corps}, ${donnees}::jsonb
          FROM customer_rank r
          JOIN loyalty_tier t ON t.id = r.tier_id
          JOIN app_user u ON u.id = r.user_id
         WHERE r.shop_id = ${p.shop_id}::uuid AND t.rank_order >= ${p.rang}
           AND u.language = ${langue}::language AND u.deleted_at IS NULL`;
    }
    return n;
  },

  /** L'aperçu d'une offre de palier : combien de clientes y ont droit aujourd'hui. */
  async eligibles(db: Tx, shopId: string, tierId: string): Promise<number> {
    const [r] = await db.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM customer_rank r
        JOIN loyalty_tier t ON t.id = r.tier_id
       WHERE r.shop_id = ${shopId}::uuid
         AND t.rank_order >= (SELECT rank_order FROM loyalty_tier WHERE id = ${tierId}::uuid)`;
    return r?.n ?? 0;
  },
};
