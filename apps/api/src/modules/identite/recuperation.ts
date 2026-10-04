/**
 * F0.3 — la récupération de compte : demande, lecture, code, confirmation.
 * Spec : `docs/specs/F0.3-recuperation.md`.
 *
 * Le chemin d'une demande :
 *   1. `demander` lit l'historique du compte visé (ou d'aucun), applique
 *      `concordance`, ÉCRIT la décision avec son échéance (`answer_at`) ;
 *   2. `lire` rend `pending` jusqu'à l'échéance, puis la décision (RR-4) ;
 *   3. acceptée : `envoyerCode` à la NOUVELLE adresse, puis `confirmer` fait
 *      passer le compte à cette adresse, coupe ses sessions, en ouvre une.
 */
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { recovery, type auth } from '@jp/contracts';
import { translate, type Language } from '@jp/i18n';
import type { PrismaClient } from '../../genere/prisma/client.js';
import { ouvrirSession } from '../../plateforme/auth.js';
import { journaliser } from '../../plateforme/audit.js';
import { contexte } from '../../plateforme/contexte.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { concordance, type Historique, type Points } from './concordance.js';
import { ERREURS } from './erreurs.js';
import { parametresOtp } from './parametres-otp.js';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** D2 — `REC-` + 8 caractères base32 : 40 bits tirés au hasard. */
export function nouveauNumero(): string {
  const octets = randomBytes(5);
  let bits = 0n;
  for (const o of octets) bits = (bits << 8n) | BigInt(o);
  let s = '';
  for (let i = 7; i >= 0; i -= 1) s += BASE32[Number((bits >> BigInt(i * 5)) & 31n)];
  return `REC-${s}`;
}

const hacher = (code: string) => createHash('sha256').update(code).digest('hex');

/**
 * La clé sous laquelle le code de récupération est rangé dans `otp_code`.
 * PAS l'adresse nue : le code de connexion ordinaire vit sous l'adresse, et
 * les deux se seraient servis l'un de l'autre — un code de récupération
 * ouvrant `/identite/otp/verifier`, ou un code d'inscription demandé par
 * n'importe qui masquant celui de la récupération (défaut trouvé en revue).
 */
export function cleCodeRecuperation(numero: string): string {
  return `recuperation:${numero}`;
}

/** Les points d'une demande NON évaluée (adresse inconnue, compte fermé, demande déjà ouverte). */
const NON_EVALUEE = { evalue: false };

/** Les commandes qui comptent : payées au moins une fois (pas un brouillon, pas une annulée). */
const ETATS_COMMANDE_REELLE = [
  'paid',
  'awaiting_threshold',
  'preparing',
  'shipped',
  'delivered',
  'confirmed',
  'refunded',
];

/**
 * L'historique réel d'un compte (RR-3). Lu en SQL et non par Prisma : les
 * noms d'articles traversent trois tables, et les colonnes de ces tables ont
 * été renommées à l'étape 8 sans que tous les modèles suivent.
 *
 * Appelé AUSSI pour une adresse sans compte, avec un identifiant qui ne
 * désigne rien : la demande fait le même travail dans les deux cas — sinon sa
 * durée dirait si l'adresse existe (R-C9, même leçon que F0.14).
 */
async function historique(db: PrismaClient, userId: string): Promise<Historique> {
  const [utilisateur, telephones, commandes] = await Promise.all([
    db.$queryRaw<{ first_name: string | null }[]>`
      SELECT first_name FROM app_user WHERE id = ${userId}::uuid`,
    db.$queryRaw<{ recipient_phone: string }[]>`
      SELECT recipient_phone FROM address
      WHERE user_id = ${userId}::uuid AND deleted_at IS NULL AND recipient_phone IS NOT NULL`,
    db.$queryRaw<{ id: string; total: number; articles: string[] }[]>`
      SELECT o.id, o.total, array_agg(a.name) AS articles
      FROM (
        SELECT id, total, created_at FROM sales_order
        WHERE buyer_id = ${userId}::uuid AND status::text = ANY(${ETATS_COMMANDE_REELLE})
        ORDER BY created_at DESC LIMIT 3
      ) o
      JOIN order_line l ON l.order_id = o.id
      JOIN variant v ON v.id = l.variant_id
      JOIN article a ON a.id = v.article_id
      GROUP BY o.id, o.total, o.created_at
      ORDER BY o.created_at DESC`,
  ]);
  const u = utilisateur[0];
  return {
    firstName: u?.first_name ?? null,
    // Les téléphones de LIVRAISON seulement : celui du compte peut être public.
    phones: telephones.map((t) => t.recipient_phone),
    orders: commandes.map((c) => ({ articles: c.articles, total: Number(c.total) })),
  };
}

type Etat =
  'pending' | 'in_progress' | 'accepted' | 'rejected' | 'confirmed' | 'cancelled' | 'expired';

/**
 * RR-4 — ce que l'on montre : `pending` jusqu'à l'échéance, quoi qu'il soit
 * décidé. Ensuite : une annulation (RR-9) se lit `rejected` — la montrer
 * dirait que les réponses étaient justes ; une acceptation échue (RR-10) se
 * lit `expired`, même si personne n'a encore écrit l'état en base.
 */
function statutVisible(etat: Etat, reponseLe: Date, maintenant: number): recovery.RecoveryStatus {
  if (maintenant < reponseLe.getTime()) return 'pending';
  if (etat === 'in_progress' || etat === 'pending') return 'pending';
  if (etat === 'cancelled') return 'rejected';
  if (
    etat === 'accepted' &&
    maintenant >= reponseLe.getTime() + recovery.RECOVERY_ACCEPTANCE_TTL_MS
  ) {
    return 'expired';
  }
  return etat;
}

export const recuperation = {
  /** RR-2 — enregistre et décide ; rend toujours `{ numero, answerAt }`. */
  async demander(
    db: PrismaClient,
    demande: recovery.RecoveryRequest,
    maintenant: number = Date.now(),
  ): Promise<recovery.RecoveryAccepted> {
    const ancienne = demande.oldEmail.trim().toLowerCase();
    const reponseLe = new Date(maintenant + recovery.RECOVERY_ANSWER_DELAY_MS);
    const numero = nouveauNumero();
    const ip = contexte()?.ipAddress;

    const cible = await db.user.findUnique({
      where: { email: ancienne },
      select: { id: true, status: true },
    });
    const compte = cible && cible.status !== 'deleted' ? cible.id : null;

    // RR-10 — une acceptation échue libère la place avant tout : sinon elle
    // bloquerait toute nouvelle demande pour toujours. Faite aussi quand il
    // n'y a pas de compte (même travail, R-C9).
    const cle = compte ?? randomUUID();
    await db.passwordRecoveryRequest.updateMany({
      where: {
        userTargetId: cle,
        statut: 'accepted',
        reponseLe: { lt: new Date(maintenant - recovery.RECOVERY_ACCEPTANCE_TTL_MS) },
      },
      data: { statut: 'expired' },
    });

    // Le même travail dans tous les cas (R-C9) : l'historique est lu même
    // quand il n'y a pas de compte, sur un identifiant qui ne désigne rien.
    const [h, refusRecents, ouverte] = await Promise.all([
      historique(db, cle),
      // Les refus ET les annulations : une annulation (RR-9) veut dire que
      // quelqu'un d'autre que la propriétaire avait les bonnes réponses — elle
      // compte pour le verrou comme un refus. Les demandes non évaluées n'ont
      // pas de compte visé : elles ne comptent pas.
      db.passwordRecoveryRequest.count({
        where: {
          userTargetId: cle,
          statut: { in: ['rejected', 'cancelled'] },
          creeLe: { gte: new Date(maintenant - recovery.RECOVERY_LOCK_MS) },
        },
      }),
      db.passwordRecoveryRequest.count({
        where: { userTargetId: cle, statut: { in: ['pending', 'accepted'] } },
      }),
    ]);

    const verdict = concordance(
      {
        firstName: demande.firstName,
        lastOrder: demande.lastOrder,
        amount: demande.amount,
        phone: demande.phone,
      },
      h,
    );

    // RR-5 — ni adresse, ni compte verrouillé, ni demande déjà ouverte : la
    // demande est enregistrée NON évaluée, et refusée — même réponse, même
    // délai. Seules les demandes évaluées comptent pour le verrou : sans
    // cela, n'importe qui fermerait la récupération de n'importe qui en
    // envoyant trois fois l'adresse.
    const evaluable =
      compte !== null && refusRecents < recovery.RECOVERY_MAX_REJECTIONS && ouverte === 0;
    const accepte = evaluable && verdict.accepted;

    const donnees = {
      numero,
      emailAncien: ancienne,
      emailNouveau: demande.newEmail.trim().toLowerCase(),
      prenomDeclare: demande.firstName,
      ...(demande.lastOrder !== undefined ? { derniereCommandeDecl: demande.lastOrder } : {}),
      ...(demande.amount !== undefined ? { montantDeclare: demande.amount } : {}),
      ...(demande.phone !== undefined ? { telephoneDeclare: demande.phone } : {}),
      ...(ip ? { ipAddress: ip } : {}),
      reponseLe,
      score: evaluable ? verdict.score : 0,
      points: evaluable ? { evalue: true, ...verdict.points } : NON_EVALUEE,
      statut: accepte ? ('accepted' as const) : ('rejected' as const),
      ...(accepte ? {} : { motifDecision: 'recovery.rejected' }),
      decideLe: new Date(maintenant),
    };

    let evaluee = evaluable;
    try {
      await db.passwordRecoveryRequest.create({
        data: { ...donnees, ...(evaluable && compte ? { userTargetId: compte } : {}) },
      });
    } catch (e) {
      // Deux demandes simultanées sur un même compte : l'index unique a
      // refusé la seconde (RR-5). Elle est enregistrée non évaluée.
      if ((e as { code?: string }).code !== 'P2002') throw e;
      evaluee = false;
      await db.passwordRecoveryRequest.create({
        data: {
          ...donnees,
          score: 0,
          points: NON_EVALUEE,
          statut: 'rejected',
          motifDecision: 'recovery.rejected',
        },
      });
    }

    // Une ligne d'audit dans TOUS les cas (R-C9 : même travail) ; les points
    // comparés, pas les valeurs (RR-3) — l'audit dit POURQUOI.
    await journaliser(db, {
      action: 'identite.recuperation.decidee',
      cibleType: 'recuperation',
      ...(evaluee && compte ? { targetId: compte } : {}),
      apres: evaluee
        ? { numero, evalue: true, score: verdict.score, points: verdict.points as Points, accepte }
        : { numero, evalue: false },
    });
    return { numero, answerAt: reponseLe.getTime() };
  },

  /** RR-4 — `pending` tant que l'échéance n'est pas passée. */
  async lire(
    db: PrismaClient,
    numero: string,
    langue: Language,
    maintenant: number = Date.now(),
  ): Promise<recovery.RecoveryStatusResponse> {
    const d = await db.passwordRecoveryRequest.findUnique({
      where: { numero },
      select: { statut: true, reponseLe: true, motifDecision: true },
    });
    if (!d) throw erreurs.introuvable();
    const status = statutVisible(d.statut, d.reponseLe, maintenant);
    return {
      numero,
      status,
      answerAt: d.reponseLe.getTime(),
      ...(status === 'rejected' ? { reason: translate('recovery.rejected', langue) } : {}),
    };
  },

  /** RR-7 — un code à la nouvelle adresse, pour une demande acceptée seulement. */
  async envoyerCode(
    db: PrismaClient,
    numero: string,
    maintenant: number = Date.now(),
  ): Promise<{ readonly expiresInS: number }> {
    const d = await acceptee(db, numero, maintenant);
    const { ttlS } = await parametresOtp(db);
    // `randomInt` exclut la borne haute : 1 000 000 pour que 999 999 existe.
    const code = randomInt(100000, 1000000).toString();
    await db.otpCode.create({
      data: {
        email: cleCodeRecuperation(numero),
        codeHash: hacher(code),
        expiresAt: new Date(maintenant + ttlS * 1000),
      },
    });
    // ⚠️ DÉVELOPPEMENT UNIQUEMENT — même garde que `demanderCode` (F0.1).
    if (process.env['OTP_EN_CLAIR'] === '1') {
      console.warn(`⚠️  [DEV] code de récupération pour ${d.emailNouveau} : ${code}`);
    }
    return { expiresInS: ttlS };
  },

  /** RR-7 — code juste : adresse changée, sessions coupées, session ouverte. */
  async confirmer(
    db: PrismaClient,
    numero: string,
    code: string,
    maintenant: number = Date.now(),
  ): Promise<auth.SessionResponse> {
    const d = await acceptee(db, numero, maintenant);
    const { maxTentatives } = await parametresOtp(db);
    const otp = await db.otpCode.findFirst({
      where: {
        email: cleCodeRecuperation(numero),
        consumedAt: null,
        expiresAt: { gt: new Date(maintenant) },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp) throw ERREURS.OTP_EXPIRE();
    if (otp.attempts >= maxTentatives) throw ERREURS.OTP_TENTATIVES_DEPASSEES();
    if (otp.codeHash !== hacher(code)) {
      await db.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
      throw ERREURS.OTP_INVALIDE(maxTentatives - otp.attempts - 1);
    }

    const userId = d.userTargetId;
    // UNE transaction (RR-7) : la demande relue VERROUILLÉE (deux
    // confirmations simultanées ne passent pas), l'adresse libre, le compte
    // encore là, le code consommé, la demande close, l'adresse changée ET
    // toutes les sessions de l'ancien accès coupées — ou rien de tout cela.
    // Couper les sessions après le commit laissait, sur un échec, un compte
    // à la nouvelle adresse avec les anciennes sessions vivantes.
    let utilisateur: {
      id: string;
      email: string;
      firstName: string | null;
      passwordFingerprint: string | null;
    };
    try {
      utilisateur = await db.$transaction(async (tx) => {
        const encore = await tx.$queryRaw<{ state: string }[]>`
          SELECT state::text FROM password_recovery_request WHERE id = ${d.id}::uuid FOR UPDATE`;
        if (encore[0]?.state !== 'accepted') throw erreurs.conflit();
        const cibleEncore = await tx.user.findUnique({
          where: { id: userId },
          select: { status: true },
        });
        if (
          !cibleEncore ||
          cibleEncore.status === 'deleted' ||
          cibleEncore.status === 'suspended'
        ) {
          throw erreurs.conflit();
        }
        const prise = await tx.user.findUnique({
          where: { email: d.emailNouveau },
          select: { id: true },
        });
        if (prise && prise.id !== userId) throw ERREURS.EMAIL_DEJA_UTILISE();
        await tx.otpCode.update({
          where: { id: otp.id },
          data: { consumedAt: new Date(maintenant) },
        });
        await tx.passwordRecoveryRequest.update({
          where: { id: d.id },
          data: { statut: 'confirmed', confirmeLe: new Date(maintenant) },
        });
        await tx.session.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date(maintenant), revokedReason: 'recuperation' },
        });
        return tx.user.update({
          where: { id: userId },
          data: { email: d.emailNouveau, emailVerifiedAt: new Date(maintenant) },
          select: { id: true, email: true, firstName: true, passwordFingerprint: true },
        });
      });
    } catch (e) {
      // Un autre compte a pris l'adresse entre la vérification et l'écriture :
      // l'unicité de `app_user.email` tranche, on le dit proprement.
      if ((e as { code?: string }).code === 'P2002') throw ERREURS.EMAIL_DEJA_UTILISE();
      throw e;
    }

    const ctx = contexte();
    const session = await ouvrirSession(db, {
      userId: utilisateur.id,
      ...(ctx?.ipAddress ? { ipAddress: ctx.ipAddress } : {}),
      ...(ctx?.appareil ? { device: ctx.appareil } : {}),
    });
    await journaliser(db, {
      action: 'identite.recuperation.confirmee',
      cibleType: 'utilisateur',
      targetId: utilisateur.id,
      apres: { numero },
    });
    return {
      token: session.jetonAcces,
      expiresAt: session.expireLe,
      jetonRafraichissement: session.jetonRafraichissement,
      rafraichissementExpireLe: session.rafraichissementExpireLe,
      sessionId: session.sessionId,
      user: {
        id: utilisateur.id,
        email: utilisateur.email,
        firstName: utilisateur.firstName,
        hasPassword: Boolean(utilisateur.passwordFingerprint),
        isNew: false,
      },
    };
  },

  /** RR-9 — la vraie propriétaire s'est connectée : ses demandes ouvertes tombent. */
  async annulerSurConnexion(db: PrismaClient, userId: string): Promise<number> {
    const { count } = await db.passwordRecoveryRequest.updateMany({
      where: { userTargetId: userId, statut: { in: ['pending', 'accepted'] } },
      data: { statut: 'cancelled' },
    });
    if (count > 0) {
      await journaliser(db, {
        action: 'identite.recuperation.annulee',
        cibleType: 'utilisateur',
        targetId: userId,
        apres: { demandes: count },
      });
    }
    return count;
  },
};

/** Une demande ACCEPTÉE et lisible (échéance passée), avec un compte visé. Sinon 409. */
async function acceptee(db: PrismaClient, numero: string, maintenant: number) {
  const d = await db.passwordRecoveryRequest.findUnique({
    where: { numero },
    select: { id: true, statut: true, reponseLe: true, emailNouveau: true, userTargetId: true },
  });
  if (!d) throw erreurs.introuvable();
  if (statutVisible(d.statut, d.reponseLe, maintenant) !== 'accepted' || d.userTargetId === null) {
    throw erreurs.conflit();
  }
  return { ...d, userTargetId: d.userTargetId };
}
