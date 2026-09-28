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
import type { PrismaClient } from '../../genere/prisma/client.js';

export interface CodeEmis {
  readonly expiresInS: number;
}

/**
 * Tire un code, range son empreinte sous `cle`, et (développement seulement)
 * l'affiche pour `destinataire`. Ne consomme rien d'autre.
 */
export async function emettreCode(
  _db: PrismaClient,
  _cle: string,
  _destinataire: string,
  _maintenant?: number,
): Promise<CodeEmis> {
  throw new Error('F0.15 — à écrire à l’étape backend (#561)');
}

/**
 * Vérifie `code` contre le dernier code actif sous `cle`. Lève
 * `OTP_EXPIRE`, `OTP_TENTATIVES_DEPASSEES` ou `OTP_INVALIDE` (et compte la
 * saisie). Rend l'identifiant de la ligne, à CONSOMMER par l'appelant dans
 * sa propre transaction.
 */
export async function verifierCode(
  _db: PrismaClient,
  _cle: string,
  _code: string,
  _maintenant?: number,
): Promise<string> {
  throw new Error('F0.15 — à écrire à l’étape backend (#561)');
}
