/**
 * Paiement d'une commande par Papi — F4.1
 *
 * Spec : docs/specs/F4.1-paiement.md. **v1 : un compte unique** — l'argent
 * arrive sur le compte marchand Papi de JP, qui reverse à la boutique (DP-07
 * amendé). Le grand livre trace ce qui est dû à chacun.
 *
 * Ordre d'exécution :
 *   `demarrer` (POST /commandes/:id/paiement)
 *     1. transaction : la commande verrouillée, à l'acheteuse, en attente de
 *        paiement ; une tentative vivante est rendue telle quelle (RP-3) ;
 *        sinon ses réservations suspendues (le minuteur s'arrête, RP-2) et
 *        une tentative `initiated` créée, référence « JP-1042-n » ;
 *     2. hors transaction : le lien demandé à Papi (réseau) ;
 *     3. le lien posé sur la tentative → `awaiting_operator`. Papi en panne :
 *        tentative `failed`, réservations reprises, 503.
 *   `notifier` (POST /paiements/papi/notification, public)
 *     1. la tentative retrouvée par sa référence, le jeton comparé (RP-6) ;
 *     2. **le lien RELU chez Papi** : c'est la relecture qui fait foi (D3),
 *        jamais le corps reçu ;
 *     3. `appliquer`.
 *   `lire` (GET /commandes/:id/paiement) : la même relecture, pour le cas où
 *   la notification se perd (Papi ne l'envoie qu'une fois).
 *   `appliquer` : payé et montant juste → `confirmer` ; lien expiré ou
 *   désactivé → tentative `expired`, réservations reprises ; tentative
 *   refusée sur un lien encore actif → motif noté, le payeur réessaie.
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { commissionOn, ariary, perMille } from '@jp/money';
import { order, payment as contrat } from '@jp/contracts';
import { translate, type Language } from '@jp/i18n';
import type { Prisma, PrismaClient } from '../../genere/prisma/client.js';
import { ErreurMetier, erreurs } from '../../plateforme/erreurs.js';
import { estUuid } from '../../plateforme/uuid.js';
import { service as commande } from '../commande/index.js';
import { reservations } from '../stock/index.js';
import { ERREURS } from './erreurs.js';
import {
  LienEnConflit,
  PrestataireIndisponible,
  type EtatLien,
  type PrestatairePaiement,
} from './prestataire.js';

const OPTIONS_TX = { maxWait: 10_000, timeout: 20_000 } as const;
/** Un lien Papi vit une heure (le minimum) : couvert par le plafond de suspension. */
const DUREE_LIEN_H = 1;
/** v1 — le bénéficiaire est le compte Papi de JP, pas un numéro de boutique (D1). */
const DESTINATION_COMPTE_JP = 'PAPI';

export interface DependancesPaiement {
  readonly prestataire: PrestatairePaiement;
  readonly urlNotification: string;
  readonly urlRetour: string;
  readonly modeTest: boolean;
}

const empreinte = (jeton: string) => createHash('sha256').update(jeton, 'utf8').digest('hex');

/** RP-6 — comparaison à temps constant de deux empreintes hexadécimales. */
function memeJeton(jeton: string, empreinteAttendue: string | null): boolean {
  if (!empreinteAttendue) return false;
  const a = Buffer.from(empreinte(jeton), 'hex');
  const b = Buffer.from(empreinteAttendue, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Les moyens que Papi nomme, tels que la base les nomme. Inconnu : `null`. */
function moyen(m: string | null): contrat.PaymentMethod | null {
  switch (m) {
    case 'MVOLA':
      return 'mvola';
    case 'ORANGE_MONEY':
      return 'orange';
    case 'AIRTEL_MONEY':
      return 'airtel';
    case 'BRED':
      return 'card';
    default:
      return null;
  }
}

// ── La vue ──────────────────────────────────────────────────────────────────

const SELECT_TENTATIVE = {
  id: true,
  orderId: true,
  status: true,
  amount: true,
  method: true,
  failureReason: true,
  merchantReference: true,
  notificationTokenHash: true,
  linkUrl: true,
  linkExpiresAt: true,
  createdAt: true,
  order: { select: { status: true } },
} as const satisfies Prisma.PaymentSelect;
type Tentative = Prisma.PaymentGetPayload<{ select: typeof SELECT_TENTATIVE }>;

const vivante = (s: contrat.PaymentStatus) => s === 'initiated' || s === 'awaiting_operator';

export function vue(t: Tentative, maintenant: Date): contrat.PaymentView {
  const ouvert =
    vivante(t.status) &&
    t.linkUrl !== null &&
    t.linkExpiresAt !== null &&
    t.linkExpiresAt > maintenant;
  return {
    paymentId: t.id,
    status: t.status,
    orderStatus: t.order.status,
    amountAriary: t.amount,
    paymentUrl: ouvert ? t.linkUrl : null,
    expiresAt: t.linkExpiresAt?.toISOString() ?? null,
    method: t.method,
    message: t.failureReason,
  };
}

// ── Les réservations de la commande ───────────────────────────────────────────

interface LigneAPayer {
  readonly id: string;
  readonly reservation_id: string | null;
  readonly variant_id: string;
  readonly shop_id: string;
  readonly quantity: number;
  readonly unit_price: number;
  readonly commission_per_mille: number;
}

/** Les lignes, **dans l'ordre des variantes** : l'ordre des verrous est le même partout. */
async function lignes(tx: Prisma.TransactionClient, orderId: string): Promise<LigneAPayer[]> {
  return tx.$queryRaw<LigneAPayer[]>`
    SELECT id, reservation_id, variant_id, shop_id, quantity, unit_price, commission_per_mille
      FROM order_line WHERE order_id = ${orderId}::uuid
     ORDER BY variant_id, id`;
}

/** Reprendre le minuteur des réservations ; celles qui ont expiré entre-temps sont laissées. */
async function reprendreTout(tx: Prisma.TransactionClient, orderId: string, maintenant: Date) {
  for (const l of await lignes(tx, orderId)) {
    if (!l.reservation_id) continue;
    try {
      await reservations.reprendre(tx, l.reservation_id, maintenant);
    } catch (e) {
      if (!(e instanceof ErreurMetier && e.code === 'RESERVATION_TERMINEE')) throw e;
    }
  }
}

// ── Démarrer ──────────────────────────────────────────────────────────────────

/**
 * RP-1 à RP-4 — le lien de paiement d'une commande en attente. Une tentative
 * vivante (lien non échu) est rendue telle quelle : deux appuis, deux
 * appareils, un seul lien.
 */
export async function demarrer(
  db: PrismaClient,
  deps: DependancesPaiement | null,
  userId: string,
  orderId: string,
  maintenant: Date = new Date(),
): Promise<contrat.PaymentView> {
  if (!estUuid(orderId)) throw erreurs.introuvable();
  if (!deps) throw ERREURS.PAIEMENT_INDISPONIBLE();

  const prep = await db.$transaction(async (tx) => {
    const [o] = await tx.$queryRaw<
      {
        id: string;
        numero: string;
        status: string;
        total: number;
        shop: string;
        prenom: string | null;
      }[]
    >`
      SELECT o.id, o.numero, o.status, o.total,
             (SELECT s.name FROM order_line l JOIN shop s ON s.id = l.shop_id
               WHERE l.order_id = o.id LIMIT 1) AS shop,
             u.first_name AS prenom
        FROM sales_order o JOIN app_user u ON u.id = o.buyer_id
       WHERE o.id = ${orderId}::uuid AND o.buyer_id = ${userId}::uuid
         FOR UPDATE OF o`;
    if (!o) throw erreurs.introuvable();
    if (o.status !== 'awaiting_payment') throw ERREURS.COMMANDE_NON_PAYABLE();

    const enCours = await tx.payment.findFirst({
      where: {
        orderId,
        status: { in: ['initiated', 'awaiting_operator'] },
        OR: [{ linkExpiresAt: null }, { linkExpiresAt: { gt: maintenant } }],
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, linkUrl: true, merchantReference: true },
    });
    if (enCours?.linkUrl) return { id: enCours.id, aCreer: false as const };

    // RP-2 — le minuteur s'arrête pendant le paiement ; une réservation
    // échue arrête tout (rien n'est suspendu : la transaction est annulée).
    for (const l of await lignes(tx, orderId)) {
      if (!l.reservation_id) throw ERREURS.RESERVATION_EXPIREE();
      try {
        await reservations.suspendre(tx, l.reservation_id, maintenant);
      } catch (e) {
        if (e instanceof ErreurMetier && e.code === 'RESERVATION_TERMINEE') {
          throw ERREURS.RESERVATION_EXPIREE();
        }
        throw e;
      }
    }

    const base = {
      numero: o.numero,
      total: o.total,
      shop: o.shop ?? 'JP',
      prenom: o.prenom?.trim() || 'Client JP',
    };
    if (enCours?.merchantReference) {
      // Une tentative créée, mais dont le lien n'a pas été posé (Papi a coupé
      // entre les deux) : même référence — Papi rend le même lien (idempotent).
      return {
        ...base,
        id: enCours.id,
        aCreer: true as const,
        reference: enCours.merchantReference,
      };
    }
    const n = (await tx.payment.count({ where: { orderId } })) + 1;
    const reference = `JP-${o.numero}-${n}`;
    const t = await tx.payment.create({
      data: {
        orderId,
        rank: 'pivot',
        beneficiaryType: 'jp',
        destinationMsisdn: DESTINATION_COMPTE_JP,
        amount: o.total,
        status: 'initiated',
        idempotencyKey: reference,
        merchantReference: reference,
        provider: 'papi',
        payerUserId: userId,
      },
      select: { id: true },
    });
    return { ...base, id: t.id, aCreer: true as const, reference };
  }, OPTIONS_TX);

  if (prep.aCreer) {
    try {
      const lien = await deps.prestataire.creerLien({
        reference: prep.reference,
        montant: prep.total,
        client: prep.prenom,
        description: `Commande ${order.formatNumero(prep.numero)} — ${prep.shop}`,
        urlSucces: `${deps.urlRetour}?issue=succes&commande=${orderId}`,
        urlEchec: `${deps.urlRetour}?issue=echec&commande=${orderId}`,
        urlNotification: `${deps.urlNotification}${contrat.PATHS.notificationPapi}`,
        dureeHeures: DUREE_LIEN_H,
        modeTest: deps.modeTest,
      });
      await db.payment.updateMany({
        where: { id: prep.id, linkUrl: null },
        data: {
          status: 'awaiting_operator',
          linkUrl: lien.url,
          linkExpiresAt: lien.expireLe,
          notificationTokenHash: empreinte(lien.jetonNotification),
        },
      });
    } catch (e) {
      if (!(e instanceof PrestataireIndisponible || e instanceof LienEnConflit)) throw e;
      if (e instanceof LienEnConflit) console.error(`[paiement] ${e.message}`);
      // RP-4 — Papi ne répond pas : la tentative échoue, le minuteur repart.
      await db.$transaction(async (tx) => {
        await tx.payment.updateMany({
          where: { id: prep.id, status: 'initiated' },
          data: { status: 'failed', failureReason: 'prestataire indisponible' },
        });
        await reprendreTout(tx, orderId, maintenant);
      }, OPTIONS_TX);
      throw ERREURS.PAIEMENT_INDISPONIBLE();
    }
  }

  const t = await db.payment.findUniqueOrThrow({
    where: { id: prep.id },
    select: SELECT_TENTATIVE,
  });
  return vue(t, maintenant);
}

// ── Relire, appliquer ─────────────────────────────────────────────────────────

/** Remboursement dû : levée pour annuler la transaction de confirmation entière. */
class Indisponible extends Error {}

/**
 * RP-5 — le paiement est passé. Dans la transaction (commande verrouillée) :
 * chaque réservation consommée (sinon vendue sur le disponible, D5) ; la
 * commande payée ; le grand livre crédité (dû à la boutique, commission) ;
 * l'acheteuse et la boutique prévenues. Une ligne qu'aucun stock ne couvre
 * plus : `Indisponible` — tout est annulé, l'appelant rembourse.
 */
async function confirmer(
  tx: Prisma.TransactionClient,
  t: Tentative,
  etat: EtatLien,
  maintenant: Date,
): Promise<void> {
  const reference = t.merchantReference ?? t.id;
  const ls = await lignes(tx, t.orderId);
  for (const l of ls) {
    let vendue = false;
    if (l.reservation_id) {
      try {
        await reservations.consommer(tx, l.reservation_id, null, maintenant);
        vendue = true;
      } catch (e) {
        if (!(e instanceof ErreurMetier && e.code === 'RESERVATION_TERMINEE')) throw e;
      }
    }
    if (!vendue) {
      vendue = await reservations.vendreSansReservation(
        tx,
        l.variant_id,
        l.quantity,
        `commande:${t.orderId}`,
        maintenant,
      );
    }
    if (!vendue) throw new Indisponible();
  }

  const methode = moyen(etat.methode);
  if (!methode) console.error(`[paiement] moyen inconnu de Papi : ${etat.methode ?? 'null'}`);
  await tx.payment.update({
    where: { id: t.id },
    data: {
      status: 'confirmed',
      method: methode ?? 'card',
      externalReference: etat.referencePrestataire ?? reference,
      failureReason: null,
    },
  });
  await commande.machine.changerStatut(tx, t.orderId, 'awaiting_payment', 'paid');

  // Le grand livre (ajout seul) : ce que JP doit à la boutique, sa commission.
  const commission = ls.reduce(
    (s, l) => s + commissionOn(ariary(l.unit_price * l.quantity), perMille(l.commission_per_mille)),
    0,
  );
  const shopId = ls[0]?.shop_id ?? null;
  // V2-9 (F7.12) — la réduction de parrainage et le bon sont payés par JP :
  // la boutique touche son dû sur le montant AVANT eux, et JP inscrit la
  // dépense au débit. Crédits − débits = montant encaissé, toujours.
  // V2-12 — seule la part JP des remises (parrainage) ; l'offre de palier et
  // le code sont payés par la boutique : ils ont déjà réduit ce qui est encaissé.
  const [avantages] = await tx.$queryRaw<{ remise: number; bon: number }[]>`
    SELECT discount - shop_discount AS remise, wallet_credit_used AS bon FROM sales_order
     WHERE id = ${t.orderId}::uuid`;
  const payeParJp = (avantages?.remise ?? 0) + (avantages?.bon ?? 0);
  const ecritures = [
    { account: 'shop' as const, holderId: shopId, amount: t.amount + payeParJp - commission },
    { account: 'jp_commission' as const, holderId: null, amount: commission },
  ].filter((e) => e.amount > 0);
  if (payeParJp > 0) {
    await tx.ledgerEntry.create({
      data: {
        paymentId: t.id,
        type: 'remise_parrainage',
        reference,
        amount: payeParJp,
        direction: 'debit',
        account: 'jp_commission',
        holderId: null,
      },
    });
  }
  for (const e of ecritures) {
    await tx.ledgerEntry.create({
      data: {
        paymentId: t.id,
        type: 'encaissement',
        reference,
        amount: e.amount,
        direction: 'credit',
        account: e.account,
        holderId: e.holderId,
      },
    });
  }

  const [o] = await tx.$queryRaw<
    {
      numero: string;
      buyer_id: string;
      acheteuse: string;
      boutique: string;
      vendeuse: string;
      shop: string;
    }[]
  >`
    SELECT o.numero, o.buyer_id, ub.language AS acheteuse, s.name AS shop,
           s.user_id AS vendeuse, us.language AS boutique
      FROM sales_order o
      JOIN app_user ub ON ub.id = o.buyer_id
      JOIN shop s ON s.id = ${shopId}::uuid
      JOIN app_user us ON us.id = s.user_id
     WHERE o.id = ${t.orderId}::uuid`;
  if (o) {
    const la = o.acheteuse as Language;
    const lb = o.boutique as Language;
    await tx.notification.createMany({
      data: [
        {
          recipientId: o.buyer_id,
          type: 'commande.payee',
          channel: 'in_app',
          title: translate('notification.order_paid.title', la),
          body: translate('notification.order_paid.body', la, { number: o.numero, shop: o.shop }),
          data: { orderId: t.orderId },
        },
        {
          recipientId: o.vendeuse,
          type: 'commande.recue',
          channel: 'in_app',
          title: translate('notification.order_received.title', lb),
          body: translate('notification.order_received.body', lb, { number: o.numero }),
          data: { orderId: t.orderId },
        },
      ],
    });
  }
}

/**
 * D5 — payé, mais plus rien à vendre : la commande est annulée, le paiement
 * reste confirmé (l'argent est arrivé), et le grand livre note ce que JP doit
 * à l'acheteuse. Le remboursement se fait hors de l'application en v1.
 */
async function rembourserDu(
  tx: Prisma.TransactionClient,
  t: Tentative,
  etat: EtatLien,
  maintenant: Date,
): Promise<void> {
  const reference = t.merchantReference ?? t.id;
  await tx.payment.update({
    where: { id: t.id },
    data: {
      status: 'confirmed',
      method: moyen(etat.methode) ?? 'card',
      externalReference: etat.referencePrestataire ?? reference,
      failureReason: 'stock épuisé avant confirmation : remboursement dû',
    },
  });
  // Annulée par ailleurs entre-temps (F3.8) : l'argent est là quand même, il est dû.
  if (t.order.status === 'awaiting_payment') {
    await commande.machine.changerStatut(tx, t.orderId, 'awaiting_payment', 'cancelled');
    await reprendreTout(tx, t.orderId, maintenant);
  }
  const [o] = await tx.$queryRaw<{ numero: string; buyer_id: string; langue: string }[]>`
    SELECT o.numero, o.buyer_id, u.language AS langue
      FROM sales_order o JOIN app_user u ON u.id = o.buyer_id
     WHERE o.id = ${t.orderId}::uuid`;
  if (!o) return;
  await tx.ledgerEntry.create({
    data: {
      paymentId: t.id,
      type: 'remboursement_du',
      reference,
      amount: t.amount,
      direction: 'credit',
      account: 'wallet',
      holderId: o.buyer_id,
    },
  });
  const l = o.langue as Language;
  await tx.notification.create({
    data: {
      recipientId: o.buyer_id,
      type: 'commande.remboursement_du',
      channel: 'in_app',
      title: translate('notification.order_refund_due.title', l),
      body: translate('notification.order_refund_due.body', l, { number: o.numero }),
      data: { orderId: t.orderId },
    },
  });
  console.error(`[paiement] remboursement dû — ${reference}`);
}

/** Appliquer ce que la relecture dit. Une tentative déjà finie ne bouge plus. */
async function appliquer(
  db: PrismaClient,
  paymentId: string,
  etat: EtatLien,
  maintenant: Date,
): Promise<void> {
  const verrouiller = (tx: Prisma.TransactionClient) =>
    tx.$queryRaw`SELECT id FROM payment WHERE id = ${paymentId}::uuid FOR UPDATE`;
  const lire = (tx: Prisma.TransactionClient) =>
    tx.payment.findUniqueOrThrow({ where: { id: paymentId }, select: SELECT_TENTATIVE });

  if (etat.lien === 'PAID' && etat.tentative === 'SUCCESS') {
    try {
      await db.$transaction(async (tx) => {
        await verrouiller(tx);
        const t = await lire(tx);
        if (!vivante(t.status)) return;
        if (Math.round(etat.montant) !== t.amount) {
          // Jamais confirmer un montant qui n'est pas celui de la commande.
          console.error(`[paiement] montant incohérent — ${t.merchantReference}`);
          await tx.payment.update({
            where: { id: t.id },
            data: { status: 'failed', failureReason: 'montant reçu différent du montant dû' },
          });
          return;
        }
        if (t.order.status !== 'awaiting_payment') throw new Indisponible();
        await confirmer(tx, t, etat, maintenant);
      }, OPTIONS_TX);
    } catch (e) {
      if (!(e instanceof Indisponible)) throw e;
      await db.$transaction(async (tx) => {
        await verrouiller(tx);
        const t = await lire(tx);
        if (vivante(t.status)) await rembourserDu(tx, t, etat, maintenant);
      }, OPTIONS_TX);
    }
    return;
  }

  await db.$transaction(async (tx) => {
    await verrouiller(tx);
    const t = await lire(tx);
    if (!vivante(t.status)) return;
    if (etat.lien === 'EXPIRED' || etat.lien === 'DISABLED') {
      await tx.payment.update({
        where: { id: t.id },
        data: { status: 'expired', failureReason: etat.message ?? t.failureReason },
      });
      await reprendreTout(tx, t.orderId, maintenant);
      return;
    }
    if (etat.tentative === 'FAILED' && etat.message !== t.failureReason) {
      // Le lien vit encore : le payeur peut réessayer sur la même page.
      await tx.payment.update({ where: { id: t.id }, data: { failureReason: etat.message } });
    }
  }, OPTIONS_TX);
}

/** Relire une tentative chez le prestataire et appliquer ce qui en revient. */
async function synchroniser(
  db: PrismaClient,
  deps: DependancesPaiement,
  t: Tentative,
  maintenant: Date,
): Promise<void> {
  if (!vivante(t.status) || !t.merchantReference || !t.linkUrl) return;
  const etat = await deps.prestataire.relire(t.merchantReference);
  if (etat) await appliquer(db, t.id, etat, maintenant);
}

/**
 * `GET /commandes/:id/paiement` — la dernière tentative, relue chez Papi si
 * elle vit encore (le filet quand la notification se perd). Papi muet : la
 * vue telle qu'en base.
 */
export async function lire(
  db: PrismaClient,
  deps: DependancesPaiement | null,
  userId: string,
  orderId: string,
  maintenant: Date = new Date(),
): Promise<contrat.PaymentView> {
  if (!estUuid(orderId)) throw erreurs.introuvable();
  const trouver = () =>
    db.payment.findFirst({
      where: { orderId, order: { buyerId: userId } },
      orderBy: { createdAt: 'desc' },
      select: SELECT_TENTATIVE,
    });
  const t = await trouver();
  if (!t) throw erreurs.introuvable();
  if (deps && vivante(t.status)) {
    try {
      await synchroniser(db, deps, t, maintenant);
    } catch (e) {
      if (!(e instanceof PrestataireIndisponible)) throw e;
    }
  }
  return vue((await trouver()) ?? t, maintenant);
}

/**
 * `POST /paiements/papi/notification` — RP-6. Le corps n'est qu'un signal :
 * la référence et le jeton (comparé à son empreinte, à temps constant).
 * Le reste du corps est ignoré ; la relecture décide.
 */
export async function notifier(
  db: PrismaClient,
  deps: DependancesPaiement | null,
  corps: { readonly merchantPaymentReference: string; readonly notificationToken: string },
  maintenant: Date = new Date(),
): Promise<void> {
  if (!deps) throw ERREURS.PAIEMENT_INDISPONIBLE();
  const t = await db.payment.findUnique({
    where: { merchantReference: corps.merchantPaymentReference },
    select: SELECT_TENTATIVE,
  });
  // Inconnue ou jeton faux : la même réponse — l'adresse est publique, elle ne
  // dit pas quels numéros de commande existent.
  if (!t || !memeJeton(corps.notificationToken, t.notificationTokenHash)) {
    throw ERREURS.NOTIFICATION_REFUSEE();
  }
  try {
    await synchroniser(db, deps, t, maintenant);
  } catch (e) {
    if (e instanceof PrestataireIndisponible) throw ERREURS.PAIEMENT_INDISPONIBLE();
    throw e;
  }
}

// ── F4.10 — le rattrapage (RB10) ────────────────────────────────────────────────

/** Une tentative plus jeune que ça est laissée à l'acheteuse et à la notification. */
const DELAI_RATTRAPAGE_MS = 2 * 60_000;
/** Une tentative sans lien après ce délai : le processus est tombé entre deux étapes. */
const DELAI_SANS_LIEN_MS = 10 * 60_000;
/** Par passage : assez pour le pilote, borné pour ne pas saturer Papi. */
const PAR_PASSAGE = 200;

export interface BilanRattrapage {
  readonly relues: number;
  readonly abandonnees: number;
  /** `true` : Papi n'a pas répondu, le passage s'est arrêté (le suivant reprend). */
  readonly interrompu: boolean;
}

/**
 * F4.10 (RB10) — **le filet de fond**. Toutes les deux minutes, chaque
 * tentative encore vivante depuis plus de 2 minutes est relue chez Papi et
 * appliquée — la notification perdue, l'acheteuse qui a fermé l'application,
 * le lien échu sans retour : rien ne reste en suspens.
 *
 * Une tentative **sans lien** (le processus est tombé entre sa création et la
 * réponse de Papi) que Papi ne connaît pas après 10 minutes : échouée, les
 * réservations reprennent leur minuteur — l'acheteuse peut repayer.
 *
 * Papi muet : le passage s'arrête net, sans rien écrire ; le suivant reprend.
 */
export async function rattraper(
  db: PrismaClient,
  deps: DependancesPaiement,
  maintenant: Date = new Date(),
): Promise<BilanRattrapage> {
  const tentatives = await db.payment.findMany({
    where: {
      provider: 'papi',
      status: { in: ['initiated', 'awaiting_operator'] },
      createdAt: { lt: new Date(maintenant.getTime() - DELAI_RATTRAPAGE_MS) },
    },
    orderBy: { createdAt: 'asc' },
    take: PAR_PASSAGE,
    select: SELECT_TENTATIVE,
  });
  let relues = 0;
  let abandonnees = 0;
  for (const t of tentatives) {
    if (!t.merchantReference) continue;
    let etat: EtatLien | null;
    try {
      etat = await deps.prestataire.relire(t.merchantReference);
    } catch (e) {
      if (e instanceof PrestataireIndisponible) return { relues, abandonnees, interrompu: true };
      throw e;
    }
    relues += 1;
    if (etat) {
      await appliquer(db, t.id, etat, maintenant);
      continue;
    }
    const orpheline =
      t.linkUrl === null && t.createdAt.getTime() < maintenant.getTime() - DELAI_SANS_LIEN_MS;
    if (!orpheline) continue;
    const echouee = await db.$transaction(async (tx) => {
      const { count } = await tx.payment.updateMany({
        where: { id: t.id, status: 'initiated', linkUrl: null },
        data: { status: 'failed', failureReason: 'lien jamais créé' },
      });
      if (count === 1) await reprendreTout(tx, t.orderId, maintenant);
      return count === 1;
    }, OPTIONS_TX);
    if (echouee) abandonnees += 1;
  }
  return { relues, abandonnees, interrompu: false };
}
