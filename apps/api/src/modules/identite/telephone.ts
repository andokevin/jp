/**
 * Identite — le téléphone en contact de livraison (F0.16)
 *
 * Spec : `docs/specs/F0.16-telephone.md`. Le numéro n'est demandé qu'à la
 * première livraison (RT-1), vérifié par SMS (RT-2) — et ne bloque JAMAIS un
 * paiement (RT-3, R-C16) : le paiement ne lit rien d'ici.
 */
import { phone as contrat } from '@jp/contracts';
import { translate } from '@jp/i18n';

import type { PrismaClient } from '../../genere/prisma/client.js';
import { journaliser } from '../../plateforme/audit.js';
import { erreurs } from '../../plateforme/erreurs.js';
import { EVENEMENTS, mesurer } from '../../observabilite/index.js';
import { EchecSms, envoyerSms, type FournisseurSms } from '../notification/index.js';
import { consommerCode, emettreCode, verifierCode } from './codes.js';
import { ERREURS } from './erreurs.js';

/** RT-2 — la clé du code porte le numéro : un code reçu sur un numéro n'en vérifie pas un autre. */
export const cleCodeTelephone = (userId: string, numero: string) => `telephone:${userId}:${numero}`;

async function compte(db: PrismaClient, userId: string) {
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { phone: true, phoneVerifiedAt: true, language: true, status: true },
  });
  // Comme `langue.ts` : un compte supprimé n'a plus de réglages.
  if (!u || u.status === 'deleted') throw erreurs.nonAuthentifie();
  return u;
}

export const telephone = {
  async lire(db: PrismaClient, userId: string): Promise<contrat.PhoneState> {
    const u = await compte(db, userId);
    return { phone: u.phone, verified: u.phone !== null && u.phoneVerifiedAt !== null };
  },

  /**
   * RT-5, RT-6 — enregistre le numéro (normalisé par le contrat), et envoie
   * un code SAUF si c'est déjà le numéro vérifié du compte.
   */
  async enregistrer(
    db: PrismaClient,
    sms: FournisseurSms,
    userId: string,
    numero: string,
    maintenant: number = Date.now(),
    /**
     * Revue (R-C16) — le débit PAR NUMÉRO a refusé : le numéro est quand même
     * enregistré, non vérifié, sans SMS. Sinon un tiers qui fait partir trois
     * SMS vers le numéro d'une acheteuse l'empêcherait de le donner.
     */
    sansSms = false,
  ): Promise<contrat.PhoneSent> {
    const u = await compte(db, userId);
    const meme = u.phone === numero;
    const skipAfterS = contrat.PHONE_SKIP_AFTER_S;
    if (meme && u.phoneVerifiedAt !== null) {
      return { phone: numero, verified: true, expiresInS: null, skipAfterS };
    }
    // RT-5 — un AUTRE numéro n'est plus vérifié ; le même garde son état.
    if (!meme) {
      await db.user.update({
        where: { id: userId },
        data: { phone: numero, phoneVerifiedAt: null },
      });
    }

    if (sansSms) return { phone: numero, verified: false, expiresInS: null, skipAfterS };

    try {
      let cout = 0;
      const { expiresInS } = await emettreCode(
        db,
        cleCodeTelephone(userId, numero),
        numero,
        maintenant,
        async (code, ttlS) => {
          ({ coutAriary: cout } = await envoyerSms(db, sms, {
            msisdn: contrat.versE164(numero),
            texte: translate('sms.phone_code', u.language, {
              code,
              minutes: Math.ceil(ttlS / 60),
            }),
          }));
        },
      );
      mesurer(EVENEMENTS.smsEnvoye, { raison: 'telephone', cout });
      return { phone: numero, verified: false, expiresInS, skipAfterS };
    } catch (e) {
      // R-C16 — le numéro reste enregistré : le client propose de continuer.
      if (e instanceof EchecSms) throw ERREURS.SMS_INDISPONIBLE();
      throw e;
    }
  },

  async verifier(
    db: PrismaClient,
    userId: string,
    code: string,
    maintenant: number = Date.now(),
  ): Promise<contrat.PhoneState> {
    const u = await compte(db, userId);
    if (u.phone === null) throw ERREURS.TELEPHONE_ABSENT();
    const numero = u.phone;
    const otpId = await verifierCode(db, cleCodeTelephone(userId, numero), code, maintenant);
    await db.$transaction(async (tx) => {
      await consommerCode(tx, otpId, maintenant);
      // Le numéro relu dans la même écriture : changé entre-temps, rien n'est vérifié.
      const { count } = await tx.user.updateMany({
        where: { id: userId, phone: numero },
        data: { phoneVerifiedAt: new Date(maintenant) },
      });
      // Le code valait pour un numéro qui n'est plus celui du compte.
      if (count === 0) throw ERREURS.OTP_EXPIRE();
    });
    await journaliser(db, {
      action: 'identite.telephone.verifie',
      cibleType: 'utilisateur',
      targetId: userId,
    });
    mesurer(EVENEMENTS.telephoneVerifie);
    return { phone: numero, verified: true };
  },
};

/**
 * RT-3 — pour la création d'une expédition (F3.3) : ce numéro est-il le
 * numéro VÉRIFIÉ de ce compte ? Figé sur `shipment.verified_phone`.
 * N'importe quelle écriture du numéro est acceptée ; illisible → faux.
 */
export async function telephoneVerifie(
  db: PrismaClient,
  userId: string,
  numero: string,
): Promise<boolean> {
  const n = contrat.normaliserTelephone(numero);
  if (n === null) return false;
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { phone: true, phoneVerifiedAt: true },
  });
  return u?.phone === n && u.phoneVerifiedAt !== null;
}
