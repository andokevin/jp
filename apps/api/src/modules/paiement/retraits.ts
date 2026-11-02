/**
 * Paiement — les retraits demandés par la boutique (lot R)
 *
 * La boutique voit ce que JP lui doit (« Mon argent ») et demande un retrait.
 * L'argent réel est sur le compte du prestataire de JP (C4M) : l'équipe vire
 * depuis son espace, puis inscrit la référence par la commande d'exploitation
 * (`scripts/argent.ts`). Aucune route n'écrit de l'argent : la boutique ne fait
 * que **demander**.
 *
 * L'ordre des choses, et pourquoi :
 *
 *   1. `demander` — sous le verrou de la boutique (le même que `reverser`) :
 *      vérifiée et numéro posé, au moins le minimum, au plus le disponible, et
 *      aucun autre retrait en cours. La ligne `requested` **bloque** son montant :
 *      `soldes` le retire du disponible, sans écriture au grand livre.
 *   2. `payer` — le virement est parti : la ligne passe `paid` avec sa
 *      référence, et l'écriture `reversement` est posée **dans la même
 *      transaction**. Le blocage tombe au moment où la dette s'écrit : le
 *      disponible ne bouge pas d'un ariary entre les deux.
 *   3. `refuser` — la ligne passe `refused` avec son motif : le blocage tombe,
 *      le montant redevient disponible, la boutique est prévenue.
 */
import { exploitation, payment as contrat } from '@jp/contracts';
import { ariary, formatBare } from '@jp/money';
import type { Prisma, PrismaClient } from '../../genere/prisma/client.js';
import { encaissementOuvert } from '../identite/index.js';
import { ERREURS } from './erreurs.js';
import {
  exigerMontant,
  OPTIONS_TX,
  prevenir,
  RefusArgent,
  remboursementsDus,
  soldes,
} from './reversements.js';

const LISTE_MAX = 20;
const ar = (n: number) => formatBare(ariary(n));

type Db = PrismaClient | Prisma.TransactionClient;

/** Un paramètre entier, lu en base ; illisible ou hors bornes : son défaut. */
async function entier(db: Db, cle: 'retrait_minimum_ar' | 'retrait_delai_h'): Promise<number> {
  const lu = await db.setting.findUnique({ where: { cle }, select: { valeur: true } });
  if (lu && exploitation.validate(cle, lu.valeur) === null) return Number(lu.valeur);
  return Number(exploitation.definition(cle)?.default);
}

/** Le verrou de la boutique : celui de `reverser`, pour que tout ce qui touche à son argent passe en file. */
const verrouiller = (tx: Prisma.TransactionClient, shopId: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reversement:${shopId}`}))`;

const SELECT_RETRAIT = {
  id: true,
  amount: true,
  status: true,
  msisdn: true,
  reference: true,
  refusedReason: true,
  requestedAt: true,
  paidAt: true,
  refusedAt: true,
} as const satisfies Prisma.WithdrawalSelect;

type LigneRetrait = Prisma.WithdrawalGetPayload<{ select: typeof SELECT_RETRAIT }>;

function vue(l: LigneRetrait): contrat.Withdrawal {
  const ferme = l.paidAt ?? l.refusedAt;
  return {
    id: l.id,
    amountAriary: l.amount,
    status: l.status,
    destination: contrat.masquerNumero(l.msisdn),
    reference: l.reference,
    refusedReason: l.refusedReason,
    requestedAt: l.requestedAt.toISOString(),
    closedAt: ferme ? ferme.toISOString() : null,
  };
}

async function regles(db: Db, shopId: string): Promise<contrat.WithdrawalRules> {
  const [minimum, delai, shop] = await Promise.all([
    entier(db, 'retrait_minimum_ar'),
    entier(db, 'retrait_delai_h'),
    db.shop.findUniqueOrThrow({
      where: { id: shopId },
      select: { verificationStatus: true, mobileMoneyMsisdn: true },
    }),
  ]);
  return {
    minimumAriary: minimum,
    delayHours: delai,
    allowed: encaissementOuvert(shop),
    destination: shop.mobileMoneyMsisdn ? contrat.masquerNumero(shop.mobileMoneyMsisdn) : null,
  };
}

/** `GET /boutique/retraits` — les règles, le retrait en cours, les 20 derniers. */
export async function lister(db: PrismaClient, shopId: string): Promise<contrat.WithdrawalList> {
  const [r, lignes] = await Promise.all([
    regles(db, shopId),
    db.withdrawal.findMany({
      where: { shopId },
      orderBy: [{ requestedAt: 'desc' }, { id: 'desc' }],
      take: LISTE_MAX,
      select: SELECT_RETRAIT,
    }),
  ]);
  const items = lignes.map(vue);
  return { rules: r, pending: items.find((w) => w.status === 'requested') ?? null, items };
}

/** `POST /boutique/retraits` — la demande ; refusée par une erreur nommée, jamais à moitié. */
export async function demander(
  db: PrismaClient,
  shopId: string,
  userId: string,
  montant: number,
  maintenant: Date = new Date(),
): Promise<contrat.Withdrawal> {
  return db.$transaction(async (tx) => {
    await verrouiller(tx, shopId);
    const shop = await tx.shop.findUniqueOrThrow({
      where: { id: shopId },
      select: { verificationStatus: true, mobileMoneyMsisdn: true },
    });
    // DP-16 — le numéro vérifié est la seule destination possible.
    if (!encaissementOuvert(shop) || !shop.mobileMoneyMsisdn) throw ERREURS.RETRAIT_IMPOSSIBLE();
    const enCours = await tx.withdrawal.findFirst({
      where: { shopId, status: 'requested' },
      select: { id: true },
    });
    if (enCours) throw ERREURS.RETRAIT_EN_COURS();
    const minimum = await entier(tx, 'retrait_minimum_ar');
    if (montant < minimum) throw ERREURS.RETRAIT_SOUS_MINIMUM(ar(minimum));
    const disponible = (await soldes(tx, shopId))[0]?.disponible ?? 0;
    if (montant > disponible)
      throw ERREURS.RETRAIT_AU_DELA_DU_DISPONIBLE(ar(Math.max(0, disponible)));
    const ligne = await tx.withdrawal.create({
      data: {
        shopId,
        requestedById: userId,
        amount: montant,
        msisdn: shop.mobileMoneyMsisdn,
        requestedAt: maintenant,
      },
      select: SELECT_RETRAIT,
    });
    return vue(ligne);
  }, OPTIONS_TX);
}

// ── L'équipe JP (commande d'exploitation) ─────────────────────────────────

export interface RetraitAFaire {
  readonly id: string;
  readonly shopId: string;
  readonly boutique: string;
  /** Le numéro entier : l'équipe en a besoin pour virer. */
  readonly msisdn: string;
  readonly montant: number;
  readonly demandeLe: Date;
}

/** Les retraits en attente de virement, les plus anciens d'abord. */
export async function aFaire(db: PrismaClient): Promise<RetraitAFaire[]> {
  const lignes = await db.withdrawal.findMany({
    where: { status: 'requested' },
    orderBy: { requestedAt: 'asc' },
    select: {
      id: true,
      shopId: true,
      msisdn: true,
      amount: true,
      requestedAt: true,
      shop: { select: { name: true } },
    },
  });
  return lignes.map((l) => ({
    id: l.id,
    shopId: l.shopId,
    boutique: l.shop.name,
    msisdn: l.msisdn,
    montant: l.amount,
    demandeLe: l.requestedAt,
  }));
}

async function exigerEnCours(tx: Prisma.TransactionClient, id: string) {
  const w = await tx.withdrawal.findUnique({
    where: { id },
    select: { id: true, shopId: true, amount: true, status: true, reference: true },
  });
  if (!w) throw new RefusArgent(`Retrait inconnu : ${id}.`);
  return w;
}

/**
 * Le virement est parti : inscrit sa référence et l'écriture `reversement`.
 * Rejoué avec la même référence : rien de plus.
 */
export async function payer(
  db: PrismaClient,
  id: string,
  reference: string,
  maintenant: Date = new Date(),
): Promise<{ readonly deja: boolean }> {
  return db.$transaction(async (tx) => {
    const premier = await exigerEnCours(tx, id);
    await verrouiller(tx, premier.shopId);
    // Relu sous le verrou : un second `payer` simultané voit le premier.
    const w = await exigerEnCours(tx, id);
    exigerMontant(w.amount, reference);
    if (w.status === 'paid' && w.reference === reference) return { deja: true };
    if (w.status !== 'requested') {
      throw new RefusArgent(`Ce retrait est déjà ${w.status === 'paid' ? 'versé' : 'refusé'}.`);
    }
    const memeReference = await tx.ledgerEntry.findFirst({
      where: { account: 'shop', holderId: w.shopId, type: 'reversement', reference },
      select: { id: true },
    });
    if (memeReference) {
      throw new RefusArgent(`La référence ${reference} est déjà inscrite pour cette boutique.`);
    }
    await tx.withdrawal.update({
      where: { id },
      data: { status: 'paid', reference, paidAt: maintenant },
    });
    // Le blocage vient de tomber : le disponible doit couvrir le versement. Un
    // signalement ouvert depuis la demande peut l'avoir fait baisser.
    const disponible = (await soldes(tx, w.shopId))[0]?.disponible ?? 0;
    if (w.amount > disponible) {
      throw new RefusArgent(
        `Le disponible n'est plus que de ${disponible} Ar (un signalement s'est peut-être ouvert) : refusez ce retrait.`,
      );
    }
    await tx.ledgerEntry.create({
      data: {
        type: 'reversement',
        reference,
        amount: w.amount,
        direction: 'debit',
        account: 'shop',
        holderId: w.shopId,
        createdAt: maintenant,
      },
    });
    const shop = await tx.shop.findUniqueOrThrow({
      where: { id: w.shopId },
      select: { userId: true },
    });
    await prevenir(tx, shop.userId, 'payout_sent', w.amount, reference);
    return { deja: false };
  }, OPTIONS_TX);
}

/** Refuse un retrait en cours : le montant redevient disponible, la boutique est prévenue. */
export async function refuser(
  db: PrismaClient,
  id: string,
  motif: string,
  maintenant: Date = new Date(),
): Promise<void> {
  if (!motif.trim())
    throw new RefusArgent('Le motif du refus est obligatoire : la boutique le lit.');
  await db.$transaction(async (tx) => {
    const premier = await exigerEnCours(tx, id);
    await verrouiller(tx, premier.shopId);
    const w = await exigerEnCours(tx, id);
    if (w.status !== 'requested') {
      throw new RefusArgent(`Ce retrait est déjà ${w.status === 'paid' ? 'versé' : 'refusé'}.`);
    }
    await tx.withdrawal.update({
      where: { id },
      data: { status: 'refused', refusedReason: motif.trim(), refusedAt: maintenant },
    });
    const shop = await tx.shop.findUniqueOrThrow({
      where: { id: w.shopId },
      select: { userId: true },
    });
    await prevenir(tx, shop.userId, 'withdrawal_refused', w.amount, motif.trim());
  }, OPTIONS_TX);
}

export interface Rapprochement {
  /** Dû aux boutiques, toutes commandes confondues : disponible + en attente + en retrait. */
  readonly duBoutiques: number;
  readonly enRetrait: number;
  readonly dejaVerse: number;
  readonly commissionsJp: number;
  readonly remboursementsDus: number;
}

/**
 * Ce que JP doit et ce qu'il a gagné, à comparer au solde du compte chez le
 * prestataire : celui-ci doit couvrir au moins `duBoutiques + remboursementsDus`.
 */
export async function rapprochement(db: PrismaClient): Promise<Rapprochement> {
  const [s, dus, commission] = await Promise.all([
    soldes(db),
    remboursementsDus(db),
    db.$queryRaw<{ net: number | null }[]>`
      SELECT SUM(CASE WHEN direction = 'credit' THEN amount ELSE -amount END)::int AS net
        FROM ledger_entry WHERE account = 'jp_commission'`,
  ]);
  const somme = (f: (x: (typeof s)[number]) => number) => s.reduce((t, x) => t + f(x), 0);
  return {
    duBoutiques: somme((x) => x.disponible + x.enAttente + x.enRetrait),
    enRetrait: somme((x) => x.enRetrait),
    dejaVerse: somme((x) => x.verse),
    commissionsJp: commission[0]?.net ?? 0,
    remboursementsDus: dus.reduce((t, d) => t + d.montant, 0),
  };
}
