/**
 * V2-9 — le parrainage (F7.12), décidé le 2026-11-05
 *
 * **Acheteuse.** L'invitée saisit le code de sa marraine avant sa première
 * commande. À la création de cette commande, `avantages` calcule la réduction
 * ligne par ligne (R-U7 : si la ligne est déjà en promotion, seule la
 * meilleure des deux remises compte — jamais l'addition), plafonnée. Quand
 * la commande est **confirmée**, le parrainage est validé et la marraine
 * reçoit un bon, posé automatiquement sur sa prochaine commande assez grosse.
 *
 * **Boutique.** La boutique invitée saisit le code avant sa première vente ;
 * à sa première commande payée, le parrainage est validé et la commission de
 * la marraine est réduite pendant N jours (`tauxCommission`).
 *
 * **Tout est payé par JP** : la commande garde son sous-total brut, la
 * boutique touche son dû complet, et le grand livre porte la dépense de JP
 * (écriture `remise_parrainage`, au paiement).
 *
 * Une réduction ou un bon posé sur une commande annulée redevient
 * disponible : la disponibilité se lit au STATUT des commandes, aucune
 * remise à zéro à oublier.
 */
import { randomInt } from 'node:crypto';
import { exploitation, referral as contrat } from '@jp/contracts';
import { translate, type Language } from '@jp/i18n';
import { ariary, formatBare } from '@jp/money';
import type { Prisma, PrismaClient } from '../../genere/prisma/client.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { ERREURS } from './erreurs.js';

type Tx = Prisma.TransactionClient | PrismaClient;

const JOUR_MS = 24 * 3_600_000;
/** Une commande « engagée » : ni annulée, ni remboursée. */
const ANNULEES = ['cancelled', 'refunded'] as const;

/** Un paramètre `parrainage_*` : la valeur en base si elle est valide, sinon le défaut. */
async function parametre(db: Tx, cle: string): Promise<number> {
  const lu = await db.setting.findUnique({ where: { cle }, select: { valeur: true } });
  if (lu && exploitation.validate(cle, lu.valeur) === null) return Number(lu.valeur);
  return Number(exploitation.definition(cle)?.default ?? 0);
}

export async function regles(
  db: Tx,
): Promise<contrat.ReferralSummary['rules'] & { facteur: number }> {
  const [
    discountPercent,
    discountMaxAriary,
    voucherAriary,
    voucherDays,
    voucherMinOrderAriary,
    commissionDays,
    facteur,
  ] = await Promise.all([
    parametre(db, 'parrainage_remise_pour_cent'),
    parametre(db, 'parrainage_remise_max_ar'),
    parametre(db, 'parrainage_bon_ar'),
    parametre(db, 'parrainage_bon_jours'),
    parametre(db, 'parrainage_bon_minimum_ar'),
    parametre(db, 'parrainage_commission_jours'),
    parametre(db, 'parrainage_commission_facteur'),
  ]);
  return {
    discountPercent,
    discountMaxAriary,
    voucherAriary,
    voucherDays,
    voucherMinOrderAriary,
    commissionDays,
    facteur,
  };
}

/** `JP` puis six caractères sans ambiguïté. */
export function nouveauCode(): string {
  let c = 'JP';
  for (let i = 0; i < 6; i += 1) {
    c += contrat.ALPHABET_PARRAINAGE[randomInt(contrat.ALPHABET_PARRAINAGE.length)];
  }
  return c;
}

/** Le code stable de `userId` pour `type`, créé au premier besoin. */
async function codeDe(db: Tx, userId: string, type: contrat.ReferralType): Promise<string> {
  const deja = await db.referralCode.findUnique({
    where: { userId_type: { userId, type } },
    select: { code: true },
  });
  if (deja) return deja.code;
  for (let essai = 0; essai < 5; essai += 1) {
    const code = nouveauCode();
    const ecrit = await db.$executeRaw`
      INSERT INTO referral_code (user_id, type, code)
      VALUES (${userId}::uuid, ${type}::referral_type, ${code})
      ON CONFLICT DO NOTHING`;
    const lu = await db.referralCode.findUnique({
      where: { userId_type: { userId, type } },
      select: { code: true },
    });
    if (lu) return lu.code;
    if (ecrit === 0) continue; // le code tiré était pris par une autre : un autre tirage
  }
  throw new Error('Aucun code de parrainage libre après cinq tirages.');
}

/** La réduction de filleule est-elle encore à prendre (aucune commande engagée ne la porte) ? */
async function remiseDisponible(
  db: Tx,
  userId: string,
  exclues: readonly string[],
): Promise<boolean> {
  const p = await db.referral.findUnique({
    where: { refereeId_type: { refereeId: userId, type: 'acheteuse' } },
    select: { status: true },
  });
  if (p?.status !== 'pending') return false;
  // V2-12 — seule la part payée par JP dit « réduction de parrainage prise » :
  // une offre de palier ou un code (payés par la boutique) ne la consomment pas.
  const [r] = await db.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM sales_order
     WHERE buyer_id = ${userId}::uuid AND discount - shop_discount > 0
       AND status NOT IN ('cancelled', 'refunded')
       AND NOT (id = ANY(${[...exclues, '00000000-0000-0000-0000-000000000000']}::uuid[]))`;
  return (r?.n ?? 0) === 0;
}

/** Le plus ancien bon utilisable : non expiré, libre ou posé sur une commande annulée (ou à remplacer). */
async function bonDisponible(
  db: Tx,
  userId: string,
  exclues: readonly string[],
  maintenant: Date,
): Promise<{ readonly id: string; readonly amount: number } | null> {
  const bons = await db.voucher.findMany({
    where: { userId, expiresAt: { gt: maintenant } },
    orderBy: { expiresAt: 'asc' },
    select: { id: true, amount: true, usedOrderId: true, usedOrder: { select: { status: true } } },
  });
  const libre = bons.find(
    (b) =>
      b.usedOrderId === null ||
      exclues.includes(b.usedOrderId) ||
      (b.usedOrder !== null && (ANNULEES as readonly string[]).includes(b.usedOrder.status)),
  );
  return libre ? { id: libre.id, amount: libre.amount } : null;
}

/** Une ligne du panier, telle que la commande va la figer. */
export interface LignePourRemise {
  readonly cle: string;
  readonly quantite: number;
  readonly prixUnitaire: number;
  /** Le prix d'avant une promotion en cours, s'il y en a une. */
  readonly prixAvant: number | null;
  /**
   * V2-12 (R-U7) — l'offre de palier de la ligne (payée par la boutique) :
   * le parrainage ne la prend que s'il fait mieux. Une seule remise par ligne.
   */
  readonly remisePalier?: number;
}

export interface Avantages {
  /** La remise de chaque ligne (R-U7), par clé de ligne. */
  readonly remises: ReadonlyMap<string, number>;
  readonly remise: number;
  readonly bon: { readonly id: string; readonly amount: number } | null;
}

/**
 * R-U7 — la remise de parrainage d'une ligne, quand une promotion la réduit
 * déjà : la meilleure des deux, jamais l'addition. Le prix figé contient
 * déjà la promotion ; on n'ajoute que ce qui dépasse.
 */
export function remiseLigne(l: LignePourRemise, pourCent: number): number {
  const brut = (l.prixAvant ?? l.prixUnitaire) * l.quantite;
  const parrainage = Math.floor((brut * pourCent) / 100);
  const promotion = l.prixAvant !== null ? (l.prixAvant - l.prixUnitaire) * l.quantite : 0;
  return Math.max(0, Math.min(parrainage - promotion, l.prixUnitaire * l.quantite));
}

export const parrainage = {
  /** `GET /moi/parrainage`. */
  async lire(
    db: PrismaClient,
    userId: string,
    maintenant = new Date(),
  ): Promise<contrat.ReferralSummary> {
    const r = await regles(db);
    const boutique = await db.shop.findFirst({
      where: { userId, deletedAt: null },
      select: { id: true },
    });
    const [codeA, codeB, filleules, bons, invitee, reduction, dispo] = await Promise.all([
      codeDe(db, userId, 'acheteuse'),
      boutique ? codeDe(db, userId, 'boutique') : Promise.resolve(null),
      db.referral.groupBy({
        by: ['type', 'status'],
        where: { sponsorId: userId },
        _count: { _all: true },
      }),
      db.voucher.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          amount: true,
          expiresAt: true,
          usedOrderId: true,
          usedOrder: { select: { status: true } },
        },
      }),
      db.referral.findMany({ where: { refereeId: userId }, select: { type: true, status: true } }),
      db.referral.findFirst({
        where: {
          sponsorId: userId,
          type: 'boutique',
          status: 'validated',
          validatedAt: { gt: new Date(maintenant.getTime() - r.commissionDays * JOUR_MS) },
        },
        orderBy: { validatedAt: 'desc' },
        select: { validatedAt: true },
      }),
      remiseDisponible(db, userId, []),
    ]);
    const compte = (type: contrat.ReferralType, status: 'pending' | 'validated') =>
      filleules.find((f) => f.type === type && f.status === status)?._count._all ?? 0;
    const statutBon = (b: (typeof bons)[number]): contrat.VoucherStatus => {
      const posee =
        b.usedOrderId !== null &&
        b.usedOrder !== null &&
        !(ANNULEES as readonly string[]).includes(b.usedOrder.status);
      if (posee) return b.usedOrder?.status === 'awaiting_payment' ? 'reserve' : 'utilise';
      return b.expiresAt.getTime() <= maintenant.getTime() ? 'expire' : 'disponible';
    };
    const { facteur: _f, ...rules } = r;
    return {
      codes: { acheteuse: codeA, boutique: codeB },
      filleules: {
        acheteuse: {
          pending: compte('acheteuse', 'pending'),
          validated: compte('acheteuse', 'validated'),
        },
        boutique: {
          pending: compte('boutique', 'pending'),
          validated: compte('boutique', 'validated'),
        },
      },
      vouchers: bons.map((b) => ({
        id: b.id,
        amountAriary: b.amount,
        expiresAt: b.expiresAt.toISOString(),
        status: statutBon(b),
      })),
      commissionReducedUntil: reduction?.validatedAt
        ? new Date(reduction.validatedAt.getTime() + r.commissionDays * JOUR_MS).toISOString()
        : null,
      invitee,
      rules,
      discountAvailable: dispo,
    };
  },

  /**
   * `POST /moi/parrainage/filleul` — rattacher l'invitée à sa marraine. Le
   * type vient du code. Refus nommés : code inconnu (404), soi-même, déjà
   * parrainée, ou trop tard (une commande déjà passée ; une vente déjà faite).
   */
  async rejoindre(db: PrismaClient, userId: string, saisie: contrat.ReferralJoin) {
    const c = await db.referralCode.findUnique({
      where: { code: saisie.code },
      select: { userId: true, type: true },
    });
    if (!c) throw erreurs.introuvable();
    if (c.userId === userId) throw ERREURS.PARRAINAGE_SOI();
    const deja = await db.referral.findUnique({
      where: { refereeId_type: { refereeId: userId, type: c.type } },
      select: { id: true },
    });
    if (deja) throw ERREURS.PARRAINAGE_DEJA();
    if (c.type === 'acheteuse') {
      const commandes = await db.salesOrder.count({
        where: { buyerId: userId, status: { notIn: [...ANNULEES] } },
      });
      if (commandes > 0) throw ERREURS.PARRAINAGE_TROP_TARD();
    } else {
      const s = await db.shop.findFirst({
        where: { userId, deletedAt: null },
        select: { id: true },
      });
      if (!s) throw ERREURS.PARRAINAGE_SANS_BOUTIQUE();
      const ventes = await db.salesOrder.count({
        where: {
          lignes: { some: { shopId: s.id } },
          status: { notIn: ['draft', 'awaiting_payment', ...ANNULEES] },
        },
      });
      if (ventes > 0) throw ERREURS.PARRAINAGE_TROP_TARD();
    }
    await db.referral.create({
      data: { type: c.type, sponsorId: c.userId, refereeId: userId, code: saisie.code },
    });
    return parrainage.lire(db, userId);
  },

  /**
   * À la création d'une commande (transaction de `commandes.creer`) : la
   * réduction de filleule et le bon, s'ils sont à prendre. `exclues` : les
   * commandes en attente de la même boutique, qui vont être rendues ou
   * remplacées — ce qu'elles portent est encore à prendre.
   */
  async avantages(
    tx: Prisma.TransactionClient,
    userId: string,
    exclues: readonly string[],
    lignes: readonly LignePourRemise[],
    maintenant: Date,
  ): Promise<Avantages> {
    const r = await regles(tx);
    const remises = new Map<string, number>();
    let remise = 0;
    if (r.discountPercent > 0 && (await remiseDisponible(tx, userId, exclues))) {
      for (const l of lignes) {
        const reste = r.discountMaxAriary - remise;
        if (reste <= 0) break;
        const d = Math.min(remiseLigne(l, r.discountPercent), reste);
        if (d > 0 && d > (l.remisePalier ?? 0)) {
          remises.set(l.cle, d);
          remise += d;
        }
      }
    }
    // Les offres de palier gardées (lignes où le parrainage ne fait pas mieux).
    const palier = lignes.reduce((s, l) => s + (remises.has(l.cle) ? 0 : (l.remisePalier ?? 0)), 0);
    const sousTotal = lignes.reduce((s, l) => s + l.prixUnitaire * l.quantite, 0) - palier;
    let bon: Avantages['bon'] = null;
    if (sousTotal - remise >= Math.max(r.voucherMinOrderAriary, 1)) {
      const b = await bonDisponible(tx, userId, exclues, maintenant);
      // Jamais une commande gratuite : le bon ne dépasse pas ce qu'il reste à payer moins 100 Ar.
      if (b) bon = { id: b.id, amount: Math.min(b.amount, sousTotal - remise - 100) };
      if (bon && bon.amount <= 0) bon = null;
    }
    return { remises, remise, bon };
  },

  /** Pose le bon sur la commande créée (il revient si elle est annulée). */
  async poserBon(tx: Prisma.TransactionClient, bonId: string, orderId: string) {
    await tx.voucher.update({ where: { id: bonId }, data: { usedOrderId: orderId } });
  },

  /**
   * La commission de la boutique, réduite si sa propriétaire est marraine
   * d'une boutique qui a fait sa première vente depuis moins de N jours.
   */
  async tauxCommission(
    tx: Prisma.TransactionClient,
    shopId: string,
    base: number,
    maintenant: Date,
  ): Promise<number> {
    const r = await regles(tx);
    if (r.commissionDays <= 0 || r.facteur >= 1000) return base;
    const s = await tx.shop.findUnique({ where: { id: shopId }, select: { userId: true } });
    if (!s) return base;
    const valide = await tx.referral.count({
      where: {
        sponsorId: s.userId,
        type: 'boutique',
        status: 'validated',
        validatedAt: { gt: new Date(maintenant.getTime() - r.commissionDays * JOUR_MS) },
      },
    });
    return valide > 0 ? Math.floor((base * r.facteur) / 1000) : base;
  },

  /**
   * RC-4 — la commission figée sur une ligne : le taux par défaut
   * (`taux_commission_defaut`), réduit si la boutique est marraine (ci-dessus).
   * Partagée par la commande et l'aperçu d'une promotion (R-U10) : la boutique
   * voit le net qu'elle touchera vraiment.
   */
  async tauxBoutique(tx: Tx, shopId: string, maintenant: Date): Promise<number> {
    const base = await parametre(tx, 'taux_commission_defaut');
    return parrainage.tauxCommission(tx as Prisma.TransactionClient, shopId, base, maintenant);
  },

  /** Une commande vient d'être payée : la première vente d'une boutique invitée valide son parrainage. */
  async surPayee(tx: Prisma.TransactionClient, orderId: string, maintenant: Date) {
    const [o] = await tx.$queryRaw<{ vendeuse: string }[]>`
      SELECT s.user_id AS vendeuse
        FROM order_line l JOIN shop s ON s.id = l.shop_id
       WHERE l.order_id = ${orderId}::uuid
       LIMIT 1`;
    if (!o) return;
    const p = await tx.referral.updateManyAndReturn({
      where: { refereeId: o.vendeuse, type: 'boutique', status: 'pending' },
      data: { status: 'validated', validatedAt: maintenant },
      select: { sponsorId: true },
    });
    const marraine = p[0];
    if (!marraine) return;
    const r = await regles(tx);
    const langue = await langueDe(tx, marraine.sponsorId);
    await tx.notification.create({
      data: {
        recipientId: marraine.sponsorId,
        type: 'parrainage.boutique',
        channel: 'in_app',
        title: translate('notification.referral_shop.title', langue),
        body: translate('notification.referral_shop.body', langue, { days: r.commissionDays }),
      },
    });
  },

  /**
   * Une commande vient d'être confirmée : si elle portait la réduction de
   * filleule, le parrainage est validé et la marraine reçoit son bon (un
   * seul par parrainage, `voucher_un_par_parrainage`).
   */
  async surConfirmee(tx: Prisma.TransactionClient, orderId: string, maintenant: Date) {
    const o = await tx.salesOrder.findUnique({
      where: { id: orderId },
      select: { buyerId: true, discount: true, shopDiscount: true },
    });
    // V2-12 — la réduction de parrainage est la part payée par JP.
    if (!o || o.discount - o.shopDiscount <= 0) return;
    const p = await tx.referral.updateManyAndReturn({
      where: { refereeId: o.buyerId, type: 'acheteuse', status: 'pending' },
      data: { status: 'validated', validatedAt: maintenant },
      select: { id: true, sponsorId: true },
    });
    const v = p[0];
    if (!v) return;
    const r = await regles(tx);
    if (r.voucherAriary <= 0) return;
    await tx.voucher.create({
      data: {
        userId: v.sponsorId,
        amount: r.voucherAriary,
        reason: 'parrainage',
        referralId: v.id,
        expiresAt: new Date(maintenant.getTime() + r.voucherDays * JOUR_MS),
      },
    });
    const langue = await langueDe(tx, v.sponsorId);
    await tx.notification.create({
      data: {
        recipientId: v.sponsorId,
        type: 'parrainage.bon',
        channel: 'in_app',
        title: translate('notification.referral_voucher.title', langue, {
          amount: formatBare(ariary(r.voucherAriary)),
        }),
        body: translate('notification.referral_voucher.body', langue, { days: r.voucherDays }),
      },
    });
  },
};

async function langueDe(tx: Prisma.TransactionClient, userId: string): Promise<Language> {
  const u = await tx.user.findUnique({ where: { id: userId }, select: { language: true } });
  return (u?.language ?? 'mg') as Language;
}
