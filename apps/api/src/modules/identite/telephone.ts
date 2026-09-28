/**
 * Identite — le téléphone en contact de livraison (F0.16)
 *
 * Spec : `docs/specs/F0.16-telephone.md`. Le numéro n'est demandé qu'à la
 * première livraison (RT-1), vérifié par SMS (RT-2) — et ne bloque JAMAIS un
 * paiement (RT-3, R-C16) : le paiement ne lit rien d'ici.
 */
import type { PrismaClient } from '../../genere/prisma/client.js';
import type { phone as contrat } from '@jp/contracts';
import type { FournisseurSms } from '../notification/sms.js';

/** RT-2 — la clé du code porte le numéro : un code reçu sur un numéro n'en vérifie pas un autre. */
export const cleCodeTelephone = (userId: string, numero: string) => `telephone:${userId}:${numero}`;

export const telephone = {
  async lire(_db: PrismaClient, _userId: string): Promise<contrat.PhoneState> {
    throw new Error('F0.16 — à écrire à l’étape backend (#567)');
  },
  /** RT-5, RT-6 — enregistre, et envoie un code sauf si ce numéro est déjà vérifié. */
  async enregistrer(
    _db: PrismaClient,
    _sms: FournisseurSms,
    _userId: string,
    _numero: string,
  ): Promise<contrat.PhoneSent> {
    throw new Error('F0.16 — à écrire à l’étape backend (#567)');
  },
  async verifier(_db: PrismaClient, _userId: string, _code: string): Promise<contrat.PhoneState> {
    throw new Error('F0.16 — à écrire à l’étape backend (#567)');
  },
};

/**
 * RT-3 — pour la création d'une expédition (F3.3) : ce numéro est-il le
 * numéro VÉRIFIÉ de ce compte ? Figé sur `shipment.verified_phone`.
 */
export async function telephoneVerifie(
  _db: PrismaClient,
  _userId: string,
  _numero: string,
): Promise<boolean> {
  throw new Error('F0.16 — à écrire à l’étape backend (#567)');
}
