/**
 * Identite — le changement d'adresse email (F0.15)
 *
 * Spec : `docs/specs/F0.15-changement-email.md`. Une machine à quatre pas :
 * `requested` (code à l'ancienne) → `old_verified` (nouvelle adresse, code à
 * la nouvelle) → `completed` (bascule, avertissement à l'ancienne) →
 * éventuellement `contested` (l'ancienne adresse a dit « ce n'est pas moi »).
 *
 * Chaque pas relit la demande `FOR UPDATE` dans sa transaction (D7) : deux
 * appels simultanés au même pas n'en font qu'un.
 */
import { createHash, randomBytes } from 'node:crypto';
import { emailChange } from '@jp/contracts';
import { translate } from '@jp/i18n';

import type { Language, Prisma, PrismaClient } from '../../genere/prisma/client.js';
import { journaliser } from '../../plateforme/audit.js';
import { urlWeb } from '../../plateforme/config.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { EVENEMENTS, mesurer } from '../../observabilite/index.js';
import { service as notifications } from '../notification/index.js';
import { consommerCode, emettreCode, verifierCode } from './codes.js';
import { ERREURS } from './erreurs.js';
import { recuperation } from './recuperation.js';

/**
 * RE-2 — les clés des codes d'une demande, jamais celles d'un autre parcours.
 * Le code de la nouvelle adresse porte l'ADRESSE dans sa clé (revue) : un code
 * reçu sur une boîte Y ne peut pas valider une bascule vers X, même si l'on
 * change d'adresse entre l'envoi et la confirmation.
 */
export function cleCodeChangement(demande: string, cote: 'ancienne'): string;
export function cleCodeChangement(demande: string, cote: 'nouvelle', adresse: string): string;
export function cleCodeChangement(
  demande: string,
  cote: 'ancienne' | 'nouvelle',
  adresse?: string,
): string {
  return cote === 'ancienne'
    ? `changement-email:${demande}:ancienne`
    : `changement-email:${demande}:nouvelle:${adresse ?? ''}`;
}

/**
 * Revue B2 — l'ANCIENNE adresse d'une bascule reste réservée pendant la
 * fenêtre de contestation : sinon l'attaquant (qui lit cette boîte, il a
 * passé le pas 1) y ouvre un autre compte, et la contestation ne peut plus
 * rendre l'adresse. `saufUserId` : le compte qui la retrouverait légitimement.
 */
export async function adresseReservee(
  db: Pick<PrismaClient, 'emailChangeRequest'>,
  email: string,
  maintenant: number = Date.now(),
  saufUserId?: string,
): Promise<boolean> {
  const n = await db.emailChangeRequest.count({
    where: {
      ancienEmail: email.toLowerCase(),
      etape: 'completed',
      contestationJusquau: { gt: new Date(maintenant) },
      ...(saufUserId !== undefined ? { userId: { not: saufUserId } } : {}),
    },
  });
  return n > 0;
}

/**
 * Revue B1 — ferme tout ce qui pourrait encore ramener le compte en arrière :
 * les demandes ouvertes (abandonnées) et les fenêtres de contestation des
 * bascules passées (échues maintenant). Appelé quand l'adresse du compte est
 * rétablie par une autorité plus forte : une contestation, ou une
 * récupération confirmée (F0.3).
 */
export async function fermerChangements(
  tx: Prisma.TransactionClient,
  userId: string,
  maintenant: number,
  saufDemande?: string,
): Promise<void> {
  await tx.emailChangeRequest.updateMany({
    where: { userId, etape: { in: ['requested', 'old_verified'] } },
    data: { etape: 'abandoned' },
  });
  await tx.emailChangeRequest.updateMany({
    where: {
      userId,
      etape: 'completed',
      contestationJusquau: { gt: new Date(maintenant) },
      ...(saufDemande !== undefined ? { id: { not: saufDemande } } : {}),
    },
    data: { contestationJusquau: new Date(maintenant) },
  });
}

/** D4 — l'empreinte du lien de contestation : c'est elle, et elle seule, qui est gardée. */
export const empreinteJeton = (jeton: string) =>
  createHash('sha256').update(jeton).digest('base64url');

export const ACTIONS_CHANGEMENT = {
  change: 'identite.email.change',
  conteste: 'identite.email.conteste',
} as const;

const OUVERTES = ['requested', 'old_verified'] as const;

interface Demande {
  readonly id: string;
  readonly userId: string;
  readonly ancienEmail: string;
  readonly nouvelEmail: string | null;
  readonly etape: 'requested' | 'old_verified';
  readonly expireLe: Date;
}

function etat(d: Demande): emailChange.EmailChangeRequest {
  return { step: d.etape, newEmail: d.nouvelEmail, expiresAt: d.expireLe.getTime() };
}

/** La demande ouverte et non échue du compte, ou `null`. */
async function ouverte(
  db: Pick<PrismaClient, 'emailChangeRequest'>,
  userId: string,
  maintenant: number,
): Promise<Demande | null> {
  const d = await db.emailChangeRequest.findFirst({
    where: { userId, etape: { in: [...OUVERTES] }, expireLe: { gt: new Date(maintenant) } },
    select: {
      id: true,
      userId: true,
      ancienEmail: true,
      nouvelEmail: true,
      etape: true,
      expireLe: true,
    },
  });
  return d as Demande | null;
}

/** La demande ouverte, à ce pas précis ; sinon `CHANGEMENT_ABSENT` (expirée, remplacée, jamais commencée). */
async function auPas(
  db: PrismaClient,
  userId: string,
  pas: Demande['etape'],
  maintenant: number,
): Promise<Demande> {
  const d = await ouverte(db, userId, maintenant);
  if (!d || d.etape !== pas) throw ERREURS.CHANGEMENT_ABSENT();
  return d;
}

/**
 * Relit la demande sous verrou, dans la transaction : un pas qui a attendu
 * un appel concurrent la retrouve peut-être déjà avancée — il s'arrête.
 */
async function verrouiller(
  tx: Prisma.TransactionClient,
  id: string,
  pas: Demande['etape'],
  maintenant: number,
): Promise<{ readonly nouvelEmail: string | null; readonly ancienEmail: string }> {
  const lignes = await tx.$queryRaw<
    { step: string; expires_at: Date; new_email: string | null; old_email: string }[]
  >`
    SELECT step::text AS step, expires_at, new_email, old_email FROM email_change_request
    WHERE id = ${id}::uuid FOR UPDATE`;
  const l = lignes[0];
  if (!l || l.step !== pas || l.expires_at.getTime() <= maintenant) {
    throw ERREURS.CHANGEMENT_ABSENT();
  }
  return { nouvelEmail: l.new_email, ancienEmail: l.old_email };
}

/**
 * Revue C2 — le compte, verrouillé, doit porter encore l'adresse du pas 1.
 * Changée entre-temps (récupération F0.3 confirmée), la demande ne vaut plus :
 * l'avertissement partirait à une adresse qui n'est plus celle du compte.
 */
async function compteEncoreA(
  tx: Prisma.TransactionClient,
  userId: string,
  adresse: string,
): Promise<void> {
  const lignes = await tx.$queryRaw<{ email: string }[]>`
    SELECT email FROM app_user WHERE id = ${userId}::uuid FOR UPDATE`;
  if (lignes[0]?.email !== adresse) throw ERREURS.CHANGEMENT_ABSENT();
}

const estDoublon = (e: unknown) => (e as { code?: string } | null)?.code === 'P2002';

export const changementEmail = {
  /** `GET /moi/email/changement` — RE-4 : de quoi reprendre au bon pas. */
  async lire(
    db: PrismaClient,
    userId: string,
    maintenant: number = Date.now(),
  ): Promise<emailChange.EmailChangeState> {
    const compte = await db.user.findUnique({
      where: { id: userId },
      select: { email: true, status: true },
    });
    if (!compte || compte.status === 'deleted') throw erreurs.nonAuthentifie();
    const d = await ouverte(db, userId, maintenant);
    return { email: compte.email, request: d ? etat(d) : null };
  },

  /** `POST /moi/email/changement` — RE-4 : abandonne l'ouverte, crée, code à l'ANCIENNE. */
  async commencer(
    db: PrismaClient,
    userId: string,
    maintenant: number = Date.now(),
  ): Promise<emailChange.EmailChangeSent> {
    const compte = await db.user.findUnique({
      where: { id: userId },
      select: { email: true, status: true },
    });
    if (!compte || compte.status === 'deleted') throw erreurs.nonAuthentifie();

    let d: Demande;
    try {
      d = (await db.$transaction(async (tx) => {
        // Les ouvertes, échues comprises : une échue occupe encore l'index
        // « une ouverte par compte » tant qu'on ne la ferme pas.
        await tx.emailChangeRequest.updateMany({
          where: { userId, etape: { in: [...OUVERTES] } },
          data: { etape: 'abandoned' },
        });
        return tx.emailChangeRequest.create({
          data: {
            userId,
            ancienEmail: compte.email,
            etape: 'requested',
            expireLe: new Date(maintenant + emailChange.EMAIL_CHANGE_TTL_MS),
          },
          select: {
            id: true,
            userId: true,
            ancienEmail: true,
            nouvelEmail: true,
            etape: true,
            expireLe: true,
          },
        });
      })) as Demande;
    } catch (e) {
      // Deux « Changer mon email » simultanés : l'index unique en laisse
      // passer un, l'autre relit l'état.
      if (estDoublon(e)) throw erreurs.conflit();
      throw e;
    }

    const { expiresInS } = await emettreCode(
      db,
      cleCodeChangement(d.id, 'ancienne'),
      compte.email,
      maintenant,
    );
    return { ...etat(d), expiresInS };
  },

  /** `POST …/ancienne` — RE-1 : le code de l'ANCIENNE adresse autorise la suite. */
  async verifierAncienne(
    db: PrismaClient,
    userId: string,
    code: string,
    maintenant: number = Date.now(),
  ): Promise<emailChange.EmailChangeRequest> {
    const d = await auPas(db, userId, 'requested', maintenant);
    const otpId = await verifierCode(db, cleCodeChangement(d.id, 'ancienne'), code, maintenant);
    await db.$transaction(async (tx) => {
      await verrouiller(tx, d.id, 'requested', maintenant);
      await consommerCode(tx, otpId, maintenant);
      await tx.emailChangeRequest.update({ where: { id: d.id }, data: { etape: 'old_verified' } });
    });
    return etat({ ...d, etape: 'old_verified' });
  },

  /**
   * `POST …/nouvelle` — RE-3 : la MÊME réponse que l'adresse soit libre ou
   * non, et le code part dans les deux cas. Le refus d'une adresse prise
   * n'arrive qu'à `confirmer`, devant quelqu'un qui a prouvé lire la boîte.
   */
  async choisirNouvelle(
    db: PrismaClient,
    userId: string,
    nouvelle: string,
    maintenant: number = Date.now(),
  ): Promise<emailChange.EmailChangeSent> {
    const d = await auPas(db, userId, 'old_verified', maintenant);
    const adresse = nouvelle.toLowerCase();
    if (adresse === d.ancienEmail) throw erreurs.requeteInvalide({ newEmail: 'identique' });
    // Gardé par le pas ET l'échéance (revue C1) : une demande close entre la
    // lecture et l'écriture n'est pas réécrite.
    const { count } = await db.emailChangeRequest.updateMany({
      where: { id: d.id, etape: 'old_verified', expireLe: { gt: new Date(maintenant) } },
      data: { nouvelEmail: adresse },
    });
    if (count === 0) throw ERREURS.CHANGEMENT_ABSENT();
    // La clé porte l'adresse : un code envoyé à une autre nouvelle adresse ne
    // vaut plus rien pour celle-ci.
    const { expiresInS } = await emettreCode(
      db,
      cleCodeChangement(d.id, 'nouvelle', adresse),
      adresse,
      maintenant,
    );
    return { ...etat({ ...d, nouvelEmail: adresse }), expiresInS };
  },

  /** `POST …/confirmer` — la bascule, l'avertissement, l'audit (RE-5, RE-7). */
  async confirmer(
    db: PrismaClient,
    userId: string,
    code: string,
    maintenant: number = Date.now(),
  ): Promise<emailChange.EmailChangeDone> {
    const d = await auPas(db, userId, 'old_verified', maintenant);
    const nouvelle = d.nouvelEmail;
    if (nouvelle === null) throw ERREURS.CHANGEMENT_ABSENT();
    const otpId = await verifierCode(
      db,
      cleCodeChangement(d.id, 'nouvelle', nouvelle),
      code,
      maintenant,
    );

    // D4 — 32 octets : 43 caractères base64url. Le clair ne sort qu'une fois.
    const jeton = randomBytes(32).toString('base64url');
    const lien = `${urlWeb(process.env)}/email/contester?jeton=${jeton}`;

    try {
      await db.$transaction(async (tx) => {
        const lue = await verrouiller(tx, d.id, 'old_verified', maintenant);
        // Revue C1 — l'adresse sous verrou est celle dont le code a été vérifié.
        if (lue.nouvelEmail !== nouvelle) throw ERREURS.CHANGEMENT_ABSENT();
        await compteEncoreA(tx, userId, lue.ancienEmail);
        // RE-3 — prise, ou réservée par la contestation d'un autre compte
        // (revue B2) ? Le refus est neutre, rien n'est consommé : la
        // transaction s'annule.
        const prise = await tx.user.findUnique({
          where: { email: nouvelle },
          select: { id: true },
        });
        if (
          (prise && prise.id !== userId) ||
          (await adresseReservee(tx, nouvelle, maintenant, userId))
        ) {
          throw ERREURS.EMAIL_INDISPONIBLE();
        }
        await consommerCode(tx, otpId, maintenant);
        const compte = await tx.user.update({
          where: { id: userId },
          data: { email: nouvelle, emailVerifiedAt: new Date(maintenant) },
          select: { language: true },
        });
        await tx.emailChangeRequest.update({
          where: { id: d.id },
          data: {
            etape: 'completed',
            basculeLe: new Date(maintenant),
            empreinteContestation: empreinteJeton(jeton),
            contestationJusquau: new Date(maintenant + emailChange.EMAIL_CHANGE_CONTEST_MS),
          },
        });
        // D5 — l'avertissement, DANS la transaction : pas de bascule sans lui.
        const langue: Language = compte.language;
        await notifications.courrielSecurite(tx, {
          destinataireId: userId,
          adresse: d.ancienEmail,
          type: 'securite.email_change',
          titre: translate('notification.email_change.title', langue),
          // Le lien n'est PAS dans le corps (revue C3) : il ne vit que dans
          // `data.lien`, que l'envoyeur insère puis efface (spec D5).
          corps: translate('notification.email_change.body', langue, { email: nouvelle }),
          donnees: { demande: d.id, nouvelle, lien },
        });
      });
    } catch (e) {
      // L'unicité de `app_user.email` tranche une course : même refus neutre.
      if (estDoublon(e)) throw ERREURS.EMAIL_INDISPONIBLE();
      throw e;
    }

    await journaliser(db, {
      action: ACTIONS_CHANGEMENT.change,
      cibleType: 'utilisateur',
      targetId: userId,
      avant: { email: d.ancienEmail },
      apres: { email: nouvelle },
    });
    mesurer(EVENEMENTS.emailChange);
    // Le code reçu sur l'ancienne adresse prouve, comme une connexion, que la
    // propriétaire la lit : ses demandes de récupération n'ont plus lieu d'être
    // (F0.3 RR-9, revue C2).
    await recuperation.annulerSurConnexion(db, userId);
    if (process.env['OTP_EN_CLAIR'] === '1') {
      console.warn(`⚠️  [DEV] lien de contestation pour ${d.ancienEmail} : ${lien}`);
    }
    return { email: nouvelle };
  },

  /**
   * `POST /identite/email/contester` — RE-5 : l'adresse revient, TOUTES les
   * sessions tombent, les identités Google sont coupées. Aucune session
   * n'est ouverte : on se reconnecte par code, sur l'adresse retrouvée.
   */
  async contester(
    db: PrismaClient,
    jeton: string,
    maintenant: number = Date.now(),
  ): Promise<emailChange.EmailChangeDone> {
    const empreinte = empreinteJeton(jeton);
    const resultat = await db.$transaction(async (tx) => {
      const lignes = await tx.$queryRaw<
        { id: string; user_id: string; old_email: string; step: string; contest_expires_at: Date }[]
      >`
        SELECT id, user_id, old_email, step::text AS step, contest_expires_at
        FROM email_change_request WHERE contest_token_hash = ${empreinte} FOR UPDATE`;
      const l = lignes[0];
      // Inconnu, déjà utilisé, périmé : une seule réponse (on ne dit pas lequel).
      if (!l || l.step !== 'completed' || l.contest_expires_at.getTime() <= maintenant) {
        throw ERREURS.CONTESTATION_INVALIDE();
      }
      const prise = await tx.user.findUnique({
        where: { email: l.old_email },
        select: { id: true },
      });
      if (prise && prise.id !== l.user_id) throw ERREURS.EMAIL_DEJA_UTILISE();
      // L'adresse d'abord : l'`UPDATE` verrouille le compte (même ordre que
      // la récupération, F0.13 revue).
      const avant = await tx.user.findUniqueOrThrow({
        where: { id: l.user_id },
        select: { email: true },
      });
      await tx.user.update({
        where: { id: l.user_id },
        data: { email: l.old_email, emailVerifiedAt: new Date(maintenant) },
      });
      await tx.session.updateMany({
        where: { userId: l.user_id, revokedAt: null },
        data: { revokedAt: new Date(maintenant), revokedReason: 'contestation_email' },
      });
      await tx.externalIdentity.deleteMany({ where: { userId: l.user_id } });
      await tx.emailChangeRequest.update({
        where: { id: l.id },
        data: { etape: 'contested', contesteLe: new Date(maintenant) },
      });
      // Revue B1 — aucun autre lien, ni demande en cours, ne ramènera le
      // compte ailleurs : l'attaquant qui a basculé deux fois tient le lien de
      // la seconde.
      await fermerChangements(tx, l.user_id, maintenant, l.id);
      return { userId: l.user_id, retablie: l.old_email, avant: avant.email };
    });

    await journaliser(db, {
      action: ACTIONS_CHANGEMENT.conteste,
      cibleType: 'utilisateur',
      targetId: resultat.userId,
      actorId: resultat.userId,
      avant: { email: resultat.avant },
      apres: { email: resultat.retablie },
    });
    mesurer(EVENEMENTS.emailConteste);
    return { email: resultat.retablie };
  },
};
