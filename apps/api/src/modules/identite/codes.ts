/**
 * Identite — les codes à six chiffres rangés sous une CLÉ (F0.3, F0.15)
 *
 * `otp_code` range un code par « adresse ». La connexion (F0.1) y met
 * l'adresse elle-même ; les parcours qui ne doivent pas se mélanger avec elle
 * y mettent une clé à espace de noms (`recuperation:<numero>`,
 * `changement-email:<demande>:ancienne`). Un code émis sous une clé ne se
 * vérifie que sous la même clé : c'est tout ce qui empêche un code de
 * connexion de servir de code de changement (F0.15 RE-2).
 *
 * Spec F0.15 D9 — écrit une fois ici, pour F0.3 et F0.15.
 */
import { createHash, randomInt } from 'node:crypto';

import type { PrismaClient } from '../../genere/prisma/client.js';
import { contexte } from '../../plateforme/contexte.js';
import { courrielCode, envoyerSansAttendre } from '../notification/index.js';
import { ERREURS } from './erreurs.js';
import { parametresOtp } from './parametres-otp.js';

export interface CodeEmis {
  readonly expiresInS: number;
}

/** L'empreinte d'un code : SHA-256, comme `otp_code.code_hash` depuis F0.1. */
export const empreinteCode = (code: string) => createHash('sha256').update(code).digest('hex');

/**
 * Tire un code, range son empreinte sous `cle`, et (développement seulement)
 * l'affiche pour `destinataire`. Seul le DERNIER code d'une clé compte :
 * `verifierCode` ne lit que lui, un code plus ancien ne vaut donc plus rien.
 */
export async function emettreCode(
  db: PrismaClient,
  cle: string,
  destinataire: string,
  maintenant: number = Date.now(),
  /**
   * F0.16 — remet le code en clair à un canal (le SMS). Appelé APRÈS
   * l'écriture de l'empreinte : un code livré est toujours vérifiable. S'il
   * lève, l'erreur remonte ; le code rangé ne sert à personne et expire seul.
   */
  livrer?: (code: string, ttlS: number) => Promise<void>,
): Promise<CodeEmis> {
  const { ttlS } = await parametresOtp(db);
  // `randomInt` exclut la borne haute : 1 000 000 pour que 999 999 existe.
  const code = randomInt(100000, 1000000).toString();
  await db.otpCode.create({
    data: {
      email: cle,
      codeHash: empreinteCode(code),
      expiresAt: new Date(maintenant + ttlS * 1000),
    },
  });
  if (livrer) await livrer(code, ttlS);
  // Lot MVP 1 — un destinataire qui est une adresse reçoit le code par
  // courriel (récupération F0.3, changement d'adresse F0.15), sans attendre.
  else if (destinataire.includes('@')) {
    void envoyerSansAttendre(courrielCode(destinataire, code, ttlS, contexte()?.language ?? 'mg'));
  }
  // ⚠️ DÉVELOPPEMENT UNIQUEMENT — même garde que `demanderCode` (F0.1).
  if (process.env['OTP_EN_CLAIR'] === '1') {
    console.warn(`⚠️  [DEV] code pour ${destinataire} (${cle}) : ${code}`);
  }
  return { expiresInS: ttlS };
}

/**
 * Vérifie `code` contre le dernier code actif sous `cle`. Lève
 * `OTP_EXPIRE`, `OTP_TENTATIVES_DEPASSEES` ou `OTP_INVALIDE` (et compte la
 * saisie). Rend l'identifiant de la ligne, à CONSOMMER par l'appelant dans
 * sa propre transaction (`consommerCode`).
 */
export async function verifierCode(
  db: PrismaClient,
  cle: string,
  code: string,
  maintenant: number = Date.now(),
): Promise<string> {
  const { maxTentatives } = await parametresOtp(db);
  const otp = await db.otpCode.findFirst({
    where: { email: cle, consumedAt: null, expiresAt: { gt: new Date(maintenant) } },
    orderBy: { createdAt: 'desc' },
  });
  if (!otp) throw ERREURS.OTP_EXPIRE();
  if (otp.attempts >= maxTentatives) throw ERREURS.OTP_TENTATIVES_DEPASSEES();
  if (otp.codeHash !== empreinteCode(code)) {
    await db.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    throw ERREURS.OTP_INVALIDE(maxTentatives - otp.attempts - 1);
  }
  return otp.id;
}

/**
 * Consomme le code vérifié, UNE fois : l'`UPDATE … WHERE consumed_at IS NULL`
 * ne touche rien si un appel concurrent l'a déjà consommé — et l'on lève
 * alors, dans la transaction de l'appelant, qui est annulée.
 */
export async function consommerCode(
  tx: Pick<PrismaClient, 'otpCode'>,
  id: string,
  maintenant: number = Date.now(),
): Promise<void> {
  const { count } = await tx.otpCode.updateMany({
    where: { id, consumedAt: null },
    data: { consumedAt: new Date(maintenant) },
  });
  if (count === 0) throw ERREURS.OTP_EXPIRE();
}
