/**
 * Notification — le SMS (F0.16, spec D3)
 *
 * Le SMS coûte : chaque envoi laisse une ligne `notification_sms` avec son
 * coût et la référence du fournisseur. Le fournisseur est INJECTÉ — un vrai
 * en production, `FOURNISSEUR_SMS_DEV` sinon, qui n'envoie rien.
 */
import type { PrismaClient } from '../../genere/prisma/client.js';

export interface EnvoiSms {
  /** Au format international (`+261…`, `versE164`). */
  readonly msisdn: string;
  readonly texte: string;
}

export interface FournisseurSms {
  /** Lève si l'envoi échoue ; rend la référence et le coût facturé. */
  envoyer(envoi: EnvoiSms): Promise<{ readonly reference: string; readonly coutAriary: number }>;
  /** Le nom écrit dans `notification_sms.operator`. */
  readonly nom: string;
}

export const FOURNISSEUR_SMS_DEV: FournisseurSms = {
  nom: 'developpement',
  envoyer: async () => {
    throw new Error('F0.16 — à écrire à l’étape backend (#567)');
  },
};

export async function envoyerSms(
  _db: PrismaClient,
  _fournisseur: FournisseurSms,
  _envoi: EnvoiSms,
): Promise<void> {
  throw new Error('F0.16 — à écrire à l’étape backend (#567)');
}
