/**
 * V2-11 — le rang client (F7.18), les paliers (F7.6), « Mes clientes »
 * (F7.5) et mon palier côté acheteuse (F7.19)
 *
 * Le rang est **par boutique** (R-R1) et ne lit que le journal des
 * commandes confirmées (R-R2, R-R11). Une commande confirmée ne peut plus
 * être remboursée (`TRANSITIONS.confirmed = []`) : le journal est définitif.
 *
 * Ordre d'exécution :
 *   1. `surConfirmee` (dans la transaction de `changerStatut`) — journalise
 *      (`UNIQUE(order_id)` : rejouer n'ajoute rien), puis `recalculer` ;
 *   2. `recalculer` — la fenêtre de 12 mois : montant, commandes,
 *      annulations après paiement → score (R-R3), palier, échéance du palier
 *      (R-R10) ; une montée de palier prévient la cliente ;
 *   3. `balayer` (chaque nuit) — rattrape le journal (R-R11), recalcule les
 *      paliers échus, prévient 30 jours avant une perte (R-R10).
 */
import { decodeCursor, encodeCursor, loyalty as contrat } from '@jp/contracts';
import { date, translate, type Language } from '@jp/i18n';
import { Prisma, type PrismaClient } from '../../genere/prisma/client.js';
import { offres } from './offres.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { estUuid } from '../../plateforme/uuid.js';

type Tx = Prisma.TransactionClient | PrismaClient;

const JOUR_MS = 86_400_000;
const TAILLE_PAGE = 30;
const OPTIONS_TX = { maxWait: 10_000, timeout: 30_000 } as const;

/** Le début de la fenêtre de récence : il y a 12 mois. */
export function debutFenetre(maintenant: Date): Date {
  const d = new Date(maintenant);
  d.setUTCMonth(d.getUTCMonth() - contrat.FENETRE_MOIS);
  return d;
}

/** Une date + 12 mois : le jour où un achat sort de la fenêtre. */
function finFenetre(achat: Date): Date {
  const d = new Date(achat);
  d.setUTCMonth(d.getUTCMonth() + contrat.FENETRE_MOIS);
  return d;
}

interface Palier extends contrat.Seuils {
  readonly id: string;
  readonly name: string;
  readonly rankOrder: number;
}

/** Les paliers de la boutique, du plus bas au plus haut ; les quatre par défaut à la première lecture. */
async function paliersDe(tx: Tx, shopId: string): Promise<readonly Palier[]> {
  const lus = await tx.loyaltyTier.findMany({
    where: { shopId },
    orderBy: { rankOrder: 'asc' },
    select: { id: true, name: true, rankOrder: true, amountThreshold: true, ordersThreshold: true },
  });
  if (lus.length > 0) return lus;
  const s = await tx.shop.findUnique({
    where: { id: shopId },
    select: { user: { select: { language: true } } },
  });
  const langue = (s?.user.language ?? 'mg') as keyof typeof contrat.NOMS_PALIERS_DEFAUT;
  const noms = contrat.NOMS_PALIERS_DEFAUT[langue] ?? contrat.NOMS_PALIERS_DEFAUT.fr;
  // Deux premières lectures simultanées : la seconde ne trouve rien à créer.
  await tx.loyaltyTier.createMany({
    data: contrat.PALIERS_DEFAUT.map((p, i) => ({
      shopId,
      name: noms[i] ?? `#${i + 1}`,
      rankOrder: i + 1,
      amountThreshold: p.amountThreshold,
      ordersThreshold: p.ordersThreshold,
    })),
    skipDuplicates: true,
  });
  return tx.loyaltyTier.findMany({
    where: { shopId },
    orderBy: { rankOrder: 'asc' },
    select: { id: true, name: true, rankOrder: true, amountThreshold: true, ordersThreshold: true },
  });
}

/**
 * R-R6 — la boutique a-t-elle de quoi classer ? Fidélisation active et cinq
 * clientes au moins : sinon, aucun palier ne se montre (ni à elle, ni aux
 * clientes).
 */
export async function visible(tx: Tx, shopId: string): Promise<boolean> {
  const s = await tx.shop.findUnique({ where: { id: shopId }, select: { loyaltyEnabled: true } });
  if (!s?.loyaltyEnabled) return false;
  const n = await tx.customerRank.count({ where: { shopId } });
  return n >= contrat.CLIENTES_MIN;
}

export async function langueDe(tx: Tx, userId: string): Promise<Language> {
  const u = await tx.user.findUnique({ where: { id: userId }, select: { language: true } });
  return (u?.language ?? 'mg') as Language;
}

/**
 * R-R10 — la date où le palier tombe sans nouvelle commande : on retire
 * les achats du plus ancien au plus récent ; le premier dont le départ fait
 * descendre le palier donne l'échéance (sa date + 12 mois).
 */
function echeance(
  achats: readonly { readonly montant: number; readonly le: Date }[],
  paliers: readonly Palier[],
  rang: number,
): Date | null {
  let montant = achats.reduce((s, a) => s + a.montant, 0);
  let commandes = achats.length;
  for (const a of achats) {
    montant -= a.montant;
    commandes -= 1;
    const reste = contrat.palierDe(paliers, montant, commandes);
    if ((reste?.rankOrder ?? 0) < rang) return finFenetre(a.le);
  }
  return null;
}

/**
 * Recalcule le rang d'une cliente chez une boutique. Rend le palier d'avant
 * et celui d'après (les rangs), pour prévenir d'une montée.
 */
async function recalculer(
  tx: Tx,
  shopId: string,
  userId: string,
  maintenant: Date,
): Promise<{ readonly avant: number; readonly apres: Palier | null }> {
  const u = await tx.user.findUnique({ where: { id: userId }, select: { deletedAt: true } });
  if (!u || u.deletedAt) {
    // US-FID-03 — une personne partie ne reste pas dans la liste.
    await tx.customerRank.deleteMany({ where: { shopId, userId } });
    return { avant: 0, apres: null };
  }
  const debut = debutFenetre(maintenant);
  const lignes = await tx.confirmedSaleLog.findMany({
    where: { shopId, userId },
    orderBy: { confirmedAt: 'asc' },
    select: { confirmedAmount: true, confirmedAt: true },
  });
  const achats = lignes
    .filter((l) => l.confirmedAt.getTime() > debut.getTime())
    .map((l) => ({ montant: l.confirmedAmount, le: l.confirmedAt }));
  const derniere = lignes[lignes.length - 1]?.confirmedAt ?? null;
  const [{ annulations } = { annulations: 0 }] = await tx.$queryRaw<{ annulations: number }[]>`
    SELECT count(*)::int AS annulations FROM sales_order o
     WHERE o.buyer_id = ${userId}::uuid AND o.status = 'refunded' AND o.cancelled_by = 'buyer'
       AND o.cancelled_at > ${debut}
       AND EXISTS (SELECT 1 FROM order_line l WHERE l.order_id = o.id AND l.shop_id = ${shopId}::uuid)`;
  const montant = achats.reduce((s, a) => s + a.montant, 0);
  const commandes = achats.length;
  const score = contrat.scoreDe({ montant, commandes, annulations });

  const s = await tx.shop.findUnique({ where: { id: shopId }, select: { loyaltyEnabled: true } });
  const paliers = s?.loyaltyEnabled ? await paliersDe(tx, shopId) : [];
  const palier = contrat.palierDe(paliers, montant, commandes);
  const garde = palier ? echeance(achats, paliers, palier.rankOrder) : null;

  const avant = await tx.customerRank.findUnique({
    where: { shopId_userId: { shopId, userId } },
    select: { tier: { select: { rankOrder: true } }, tierKeptUntil: true, tierWarnedAt: true },
  });
  // Une échéance qui change (nouvelle commande) rouvre l'avertissement.
  const memeEcheance = (avant?.tierKeptUntil?.getTime() ?? null) === (garde?.getTime() ?? null);
  const donnees = {
    tierId: palier?.id ?? null,
    score,
    totalAmount: montant,
    orderCount: commandes,
    lastOrderAt: derniere,
    cancellationsCount: annulations,
    tierKeptUntil: garde,
    tierWarnedAt: memeEcheance ? (avant?.tierWarnedAt ?? null) : null,
    computedAt: maintenant,
  };
  await tx.customerRank.upsert({
    where: { shopId_userId: { shopId, userId } },
    create: { shopId, userId, ...donnees },
    update: donnees,
  });
  return { avant: avant?.tier?.rankOrder ?? 0, apres: palier };
}

/** Une montée de palier, dite à la cliente — seulement si la boutique classe (R-R6). */
async function prevenirMontee(
  tx: Tx,
  shopId: string,
  userId: string,
  r: Awaited<ReturnType<typeof recalculer>>,
): Promise<void> {
  if (!r.apres || r.apres.rankOrder <= r.avant) return;
  if (!(await visible(tx, shopId))) return;
  const s = await tx.shop.findUnique({ where: { id: shopId }, select: { name: true, slug: true } });
  if (!s) return;
  const langue = await langueDe(tx, userId);
  await tx.notification.create({
    data: {
      recipientId: userId,
      type: 'fidelite.palier',
      channel: 'in_app',
      title: translate('notification.tier_up.title', langue, { tier: r.apres.name, shop: s.name }),
      body: translate('notification.tier_up.body', langue),
      data: { shopSlug: s.slug },
    },
  });
}

/** R-R11 — rattrape le journal depuis les commandes confirmées. Rend les couples ajoutés. */
async function rattraper(tx: Tx): Promise<readonly { shop_id: string; user_id: string }[]> {
  return tx.$queryRaw<{ shop_id: string; user_id: string }[]>`
    INSERT INTO confirmed_sale_log (id, shop_id, user_id, order_id, confirmed_amount, confirmed_at)
    SELECT gen_random_uuid(),
           (SELECT l.shop_id FROM order_line l WHERE l.order_id = o.id LIMIT 1),
           o.buyer_id, o.id, o.subtotal,
           COALESCE((SELECT max(e.occurred_at) FROM shipment s
                       JOIN shipment_event e ON e.shipment_id = s.id
                      WHERE s.order_id = o.id AND e.status = 'confirmed'), o.updated_at)
      FROM sales_order o
     WHERE o.status = 'confirmed'
       AND NOT EXISTS (SELECT 1 FROM confirmed_sale_log c WHERE c.order_id = o.id)
       AND EXISTS (SELECT 1 FROM order_line l WHERE l.order_id = o.id)
    ON CONFLICT (order_id) DO NOTHING
    RETURNING shop_id, user_id`;
}

/** La ligne de « Mes clientes », telle que la base la rend. */
interface LigneCliente {
  readonly user_id: string;
  readonly first_name: string | null;
  readonly photo_url: string | null;
  readonly tier_id: string | null;
  readonly tier_name: string | null;
  readonly tier_rank: number | null;
  readonly score: number;
  readonly total_amount: number;
  readonly order_count: number;
  readonly last_order_at: Date | null;
}

function versCliente(l: LigneCliente, montrerPalier: boolean): contrat.Customer {
  return {
    userId: l.user_id,
    firstName: l.first_name,
    photoUrl: l.photo_url,
    tier:
      montrerPalier && l.tier_id && l.tier_name !== null && l.tier_rank !== null
        ? { id: l.tier_id, name: l.tier_name, rankOrder: l.tier_rank }
        : null,
    score: l.score,
    amountAriary: l.total_amount,
    orders: l.order_count,
    lastOrderAt: l.last_order_at?.toISOString() ?? null,
  };
}

/**
 * V2-12 (F7.24) — le rang du palier de la cliente chez la boutique, relu
 * côté serveur (R-U5) ; 0 sans palier, ou si la boutique ne classe pas.
 */
export async function rangPalier(tx: Tx, shopId: string, userId: string | null): Promise<number> {
  if (!userId || !(await visible(tx, shopId))) return 0;
  const r = await tx.customerRank.findUnique({
    where: { shopId_userId: { shopId, userId } },
    select: { tier: { select: { rankOrder: true } } },
  });
  return r?.tier?.rankOrder ?? 0;
}

const SELECT_CLIENTE = Prisma.sql`
  SELECT r.user_id, u.first_name, u.photo_url, t.id AS tier_id, t.name AS tier_name,
         t.rank_order AS tier_rank, r.score, r.total_amount, r.order_count, r.last_order_at
    FROM customer_rank r
    JOIN app_user u ON u.id = r.user_id
    LEFT JOIN loyalty_tier t ON t.id = r.tier_id`;

export const rang = {
  /** À la confirmation d'une commande (transaction de `changerStatut`). */
  async surConfirmee(tx: Prisma.TransactionClient, orderId: string, maintenant: Date) {
    const [o] = await tx.$queryRaw<{ shop_id: string; buyer_id: string; subtotal: number }[]>`
      SELECT (SELECT l.shop_id FROM order_line l WHERE l.order_id = o.id LIMIT 1) AS shop_id,
             o.buyer_id, o.subtotal
        FROM sales_order o WHERE o.id = ${orderId}::uuid`;
    if (!o?.shop_id) return;
    await tx.$executeRaw`
      INSERT INTO confirmed_sale_log (id, shop_id, user_id, order_id, confirmed_amount, confirmed_at)
      VALUES (gen_random_uuid(), ${o.shop_id}::uuid, ${o.buyer_id}::uuid, ${orderId}::uuid,
              ${o.subtotal}, ${maintenant})
      ON CONFLICT (order_id) DO NOTHING`;
    const r = await recalculer(tx, o.shop_id, o.buyer_id, maintenant);
    await prevenirMontee(tx, o.shop_id, o.buyer_id, r);
  },

  /**
   * Chaque nuit : le journal rattrapé (R-R11), les paliers échus recalculés,
   * l'avertissement 30 jours avant une perte (R-R10). Rejouée, ne refait rien.
   */
  async balayer(
    db: PrismaClient,
    maintenant = new Date(),
  ): Promise<{ readonly recalcules: number; readonly prevenues: number }> {
    const ajoutes = await rattraper(db);
    const echus = await db.customerRank.findMany({
      where: { tierKeptUntil: { lte: maintenant } },
      select: { shopId: true, userId: true },
    });
    const couples = new Map<string, { shopId: string; userId: string }>();
    for (const a of ajoutes)
      couples.set(`${a.shop_id}:${a.user_id}`, { shopId: a.shop_id, userId: a.user_id });
    for (const e of echus) couples.set(`${e.shopId}:${e.userId}`, e);
    for (const c of couples.values()) {
      await db.$transaction((tx) => recalculer(tx, c.shopId, c.userId, maintenant), OPTIONS_TX);
    }

    const bientot = await db.customerRank.findMany({
      where: {
        tierKeptUntil: {
          gt: maintenant,
          lte: new Date(maintenant.getTime() + contrat.AVERTISSEMENT_JOURS * JOUR_MS),
        },
        tierWarnedAt: null,
        tierId: { not: null },
      },
      select: {
        shopId: true,
        userId: true,
        tierKeptUntil: true,
        tier: { select: { name: true } },
        shop: { select: { name: true, slug: true } },
      },
    });
    let prevenues = 0;
    for (const b of bientot) {
      if (!b.tierKeptUntil || !b.tier || !(await visible(db, b.shopId))) continue;
      const langue = await langueDe(db, b.userId);
      // L'avertissement est posé avec la notification : rejouer ne renvoie rien.
      const pose = await db.customerRank.updateMany({
        where: { shopId: b.shopId, userId: b.userId, tierWarnedAt: null },
        data: { tierWarnedAt: maintenant },
      });
      if (pose.count === 0) continue;
      await db.notification.create({
        data: {
          recipientId: b.userId,
          type: 'fidelite.palier_echeance',
          channel: 'in_app',
          title: translate('notification.tier_ending.title', langue, {
            tier: b.tier.name,
            shop: b.shop.name,
          }),
          body: translate('notification.tier_ending.body', langue, {
            date: date(b.tierKeptUntil, langue),
          }),
          data: { shopSlug: b.shop.slug },
        },
      });
      prevenues += 1;
    }
    return { recalcules: couples.size, prevenues };
  },

  /** `GET /boutique/paliers`. */
  async lirePaliers(db: PrismaClient, shopId: string): Promise<contrat.Tiers> {
    const s = await db.shop.findUniqueOrThrow({
      where: { id: shopId },
      select: { loyaltyEnabled: true },
    });
    return { enabled: s.loyaltyEnabled, tiers: [...(await paliersDe(db, shopId))] };
  },

  /**
   * `PUT /boutique/paliers` — l'état cible. Les paliers gardent leur
   * identifiant par rang (les promotions réservées à un palier le suivent) ;
   * puis toutes les clientes sont recalculées.
   */
  async fixerPaliers(
    db: PrismaClient,
    shopId: string,
    saisie: contrat.TiersSet,
    maintenant = new Date(),
  ): Promise<contrat.Tiers> {
    const probleme = contrat.problemePaliers(saisie.tiers);
    if (probleme) throw erreurs.requeteInvalide({ tiers: probleme });
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM shop WHERE id = ${shopId}::uuid FOR UPDATE`;
      await tx.shop.update({ where: { id: shopId }, data: { loyaltyEnabled: saisie.enabled } });
      const actuels = await paliersDe(tx, shopId);
      for (const [i, t] of saisie.tiers.entries()) {
        const rankOrder = i + 1;
        const deja = actuels.find((a) => a.rankOrder === rankOrder);
        if (deja) {
          await tx.loyaltyTier.update({ where: { id: deja.id }, data: { ...t } });
        } else {
          await tx.loyaltyTier.create({ data: { shopId, rankOrder, ...t } });
        }
      }
      // Les paliers en trop partent ; leurs clientes sont recalculées ci-dessous.
      await tx.loyaltyTier.deleteMany({
        where: { shopId, rankOrder: { gt: saisie.tiers.length } },
      });
    }, OPTIONS_TX);
    const clientes = await db.customerRank.findMany({
      where: { shopId },
      select: { userId: true },
    });
    for (const c of clientes) {
      await db.$transaction((tx) => recalculer(tx, shopId, c.userId, maintenant), OPTIONS_TX);
    }
    return rang.lirePaliers(db, shopId);
  },

  /** `GET /boutique/clientes` — F7.5, par rang (ou du mois, ou récentes) ; filtres palier, inactives. */
  async lister(
    db: PrismaClient,
    shopId: string,
    q: contrat.CustomerListQuery,
    maintenant = new Date(),
  ): Promise<contrat.CustomerList> {
    const count = await db.customerRank.count({ where: { shopId } });
    const s = await db.shop.findUniqueOrThrow({
      where: { id: shopId },
      select: { loyaltyEnabled: true },
    });
    const starting = count < contrat.CLIENTES_MIN;
    const montrer = s.loyaltyEnabled && !starting;
    // R-R6 — au démarrage, aucun classement : les plus récentes d'abord.
    const tri = starting ? 'recentes' : q.tri;
    const position = q.curseur ? decodeCursor(q.curseur) : null;
    const offset = typeof position?.['o'] === 'number' ? position['o'] : 0;
    const filtres: Prisma.Sql[] = [Prisma.sql`r.shop_id = ${shopId}::uuid`];
    if (q.palier && montrer) filtres.push(Prisma.sql`r.tier_id = ${q.palier}::uuid`);
    if (q.inactivesJours) {
      filtres.push(
        Prisma.sql`r.last_order_at < ${new Date(maintenant.getTime() - q.inactivesJours * JOUR_MS)}`,
      );
    }
    const ordre =
      tri === 'mois'
        ? Prisma.sql`(SELECT COALESCE(sum(c.confirmed_amount), 0) FROM confirmed_sale_log c
                       WHERE c.shop_id = r.shop_id AND c.user_id = r.user_id
                         AND c.confirmed_at > ${new Date(maintenant.getTime() - 30 * JOUR_MS)}) DESC,
                      r.score DESC`
        : tri === 'recentes'
          ? Prisma.sql`r.last_order_at DESC NULLS LAST`
          : Prisma.sql`r.score DESC, r.last_order_at DESC NULLS LAST`;
    const lignes = await db.$queryRaw<LigneCliente[]>`
      ${SELECT_CLIENTE}
       WHERE ${Prisma.join(filtres, ' AND ')}
       ORDER BY ${ordre}, r.user_id
       LIMIT ${TAILLE_PAGE + 1} OFFSET ${offset}`;
    const suite = lignes.length > TAILLE_PAGE;
    return {
      starting,
      count,
      elements: lignes.slice(0, TAILLE_PAGE).map((l) => versCliente(l, montrer)),
      curseurSuivant: suite ? encodeCursor({ o: offset + TAILLE_PAGE }) : null,
    };
  },

  /** `GET /boutique/clientes/:id` — la fiche : rien d'une autre boutique (R-R1). */
  async fiche(db: PrismaClient, shopId: string, userId: string): Promise<contrat.CustomerDetail> {
    if (!estUuid(userId)) throw erreurs.introuvable();
    const [l] = await db.$queryRaw<LigneCliente[]>`
      ${SELECT_CLIENTE} WHERE r.shop_id = ${shopId}::uuid AND r.user_id = ${userId}::uuid`;
    if (!l) throw erreurs.introuvable();
    const montrer = await visible(db, shopId);
    const commandes = await db.$queryRaw<
      { id: string; numero: string; status: string; total: number; created_at: Date }[]
    >`
      SELECT o.id, o.numero, o.status::text, o.total, o.created_at FROM sales_order o
       WHERE o.buyer_id = ${userId}::uuid AND o.status <> 'draft'
         AND EXISTS (SELECT 1 FROM order_line x WHERE x.order_id = o.id AND x.shop_id = ${shopId}::uuid)
       ORDER BY o.created_at DESC LIMIT 20`;
    const tailles = await db.$queryRaw<{ taille: string }[]>`
      SELECT DISTINCT v.taille FROM order_line x
        JOIN sales_order o ON o.id = x.order_id JOIN variant v ON v.id = x.variant_id
       WHERE o.buyer_id = ${userId}::uuid AND o.status = 'confirmed' AND x.shop_id = ${shopId}::uuid
         AND v.taille <> 'taille_unique' ORDER BY v.taille`;
    const preferes = await db.$queryRaw<{ id: string; name: string; quantite: number }[]>`
      SELECT a.id, a.name, sum(x.quantity)::int AS quantite FROM order_line x
        JOIN sales_order o ON o.id = x.order_id JOIN variant v ON v.id = x.variant_id
        JOIN article a ON a.id = v.article_id
       WHERE o.buyer_id = ${userId}::uuid AND o.status = 'confirmed' AND x.shop_id = ${shopId}::uuid
       GROUP BY a.id, a.name ORDER BY quantite DESC, a.name LIMIT 3`;
    const litiges = await db.orderDispute.count({ where: { shopId, openedById: userId } });
    const [r, note] = await Promise.all([
      db.customerRank.findUniqueOrThrow({
        where: { shopId_userId: { shopId, userId } },
        select: { cancellationsCount: true, tierKeptUntil: true },
      }),
      db.customerNote.findUnique({
        where: { shopId_userId: { shopId, userId } },
        select: { text: true },
      }),
    ]);
    return {
      // V2-12 (F7.9) — les codes envoyés à cette cliente.
      codes: await offres.codesDe(db, userId, shopId),
      customer: versCliente(l, montrer),
      orders: commandes.map((o) => ({
        id: o.id,
        number: o.numero,
        status: o.status,
        totalAriary: o.total,
        createdAt: o.created_at.toISOString(),
      })),
      sizes: tailles.map((t) => t.taille),
      favoriteArticles: preferes.map((p) => ({ id: p.id, name: p.name, quantity: p.quantite })),
      disputes: litiges,
      cancellationsAfterPayment: r.cancellationsCount,
      note: note?.text ?? null,
      tierKeptUntil: montrer ? (r.tierKeptUntil?.toISOString() ?? null) : null,
    };
  },

  /** `PUT /boutique/clientes/:id/note` — la note privée ; vide : effacée. Ses clientes seulement. */
  async fixerNote(
    db: PrismaClient,
    shopId: string,
    userId: string,
    saisie: contrat.CustomerNoteSet,
  ): Promise<{ readonly note: string | null }> {
    if (!estUuid(userId)) throw erreurs.introuvable();
    const cliente = await db.customerRank.count({ where: { shopId, userId } });
    if (cliente === 0) throw erreurs.introuvable();
    const texte = saisie.text?.trim() ? saisie.text.trim() : null;
    if (texte === null) {
      await db.customerNote.deleteMany({ where: { shopId, userId } });
      return { note: null };
    }
    await db.customerNote.upsert({
      where: { shopId_userId: { shopId, userId } },
      create: { shopId, userId, text: texte },
      update: { text: texte },
    });
    return { note: texte };
  },

  /** `GET /boutiques/:ref/mon-palier` — F7.19 : mon palier, et ce qui manque pour le suivant. */
  async monPalier(db: PrismaClient, userId: string, ref: string): Promise<contrat.MyTier> {
    const s = await db.shop.findFirst({
      where: estUuid(ref)
        ? { id: ref.toLowerCase(), deletedAt: null }
        : { slug: ref, deletedAt: null },
      select: { id: true },
    });
    if (!s) throw erreurs.introuvable();
    // V2-12 (F7.9) — mes codes encore utilisables : ils valent même sans paliers.
    const codes = (await offres.codesDe(db, userId, s.id)).filter(
      (c) => c.status === 'disponible' || c.status === 'reserve',
    );
    const vide: contrat.MyTier = {
      visible: false,
      tier: null,
      next: null,
      keptUntil: null,
      amountAriary: 0,
      orders: 0,
      offers: [],
      codes,
    };
    if (!(await visible(db, s.id))) return vide;
    const r = await db.customerRank.findUnique({
      where: { shopId_userId: { shopId: s.id, userId } },
      select: {
        totalAmount: true,
        orderCount: true,
        tierKeptUntil: true,
        tier: { select: { name: true, rankOrder: true } },
      },
    });
    const paliers = await paliersDe(db, s.id);
    const montant = r?.totalAmount ?? 0;
    const commandes = r?.orderCount ?? 0;
    const actuel = r?.tier ?? null;
    const suivant = paliers.find((p) => p.rankOrder > (actuel?.rankOrder ?? 0)) ?? null;
    const m = suivant ? contrat.manque(suivant, montant, commandes) : null;
    return {
      visible: true,
      tier: actuel,
      next:
        suivant && m
          ? { name: suivant.name, orders: m.orders, amountAriary: m.amountAriary }
          : null,
      keptUntil: r?.tierKeptUntil?.toISOString() ?? null,
      amountAriary: montant,
      orders: commandes,
      // V2-12 (F7.24) — les offres de palier : les miennes, et celles à gagner (grisées).
      offers: await offres.pourVitrine(db, s.id, userId),
      codes,
    };
  },
};
