/**
 * Notification — le SMS (F0.16, spec D3)
 *
 * Le SMS coûte : chaque envoi laisse une ligne `notification_sms` avec son
 * coût et la référence du fournisseur. Le fournisseur est INJECTÉ — un vrai
 * en production, `FOURNISSEUR_SMS_DEV` sinon, qui n'envoie rien.
 */
import { randomUUID } from 'node:crypto';

import type { PrismaClient } from '../../genere/prisma/client.js';
import { EVENEMENTS, mesurer } from '../../observabilite/index.js';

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
  /** Faux pour le fournisseur de développement : la ligne reste `pending`. */
  readonly reel: boolean;
}

/**
 * Le fournisseur de développement : n'envoie rien. Le texte n'est affiché
 * qu'avec `OTP_EN_CLAIR=1`, comme les codes par courriel (F0.1) — un texte de
 * SMS contient un code.
 */
export const FOURNISSEUR_SMS_DEV: FournisseurSms = {
  nom: 'developpement',
  reel: false,
  envoyer: async ({ msisdn, texte }) => {
    if (process.env['OTP_EN_CLAIR'] === '1') {
      console.warn(`⚠️  [DEV] SMS pour ${masquerMsisdn(msisdn)} : ${texte}`);
    }
    return { reference: `dev-${randomUUID()}`, coutAriary: 0 };
  },
};

/** L'échec d'un fournisseur réel : 503 à l'appelant, ligne `failed` gardée. */
export class EchecSms extends Error {
  override readonly name = 'EchecSms';
}

/** Revue — un fournisseur qui ne répond pas ne doit pas figer l'écran de l'acheteuse. */
export const DELAI_SMS_MS = 10_000;

/** `+261341234567` → `+26134•••••67` : un journal n'a pas à garder un numéro entier. */
export const masquerMsisdn = (msisdn: string) =>
  msisdn.length > 8 ? `${msisdn.slice(0, 6)}•••••${msisdn.slice(-2)}` : '•••';

/**
 * Envoie et JOURNALISE. La ligne est écrite dans tous les cas — envoyé,
 * échoué ou simulé — : c'est elle qui fait la facture du mois, et un échec
 * répété vers un même numéro est un signal (numéro mort, fournisseur en panne).
 *
 * Seul l'ENVOI est sous `try` (revue) : un SMS parti et facturé dont la
 * ligne ne s'écrirait pas ne doit pas être compté comme un échec.
 */
export async function envoyerSms(
  db: PrismaClient,
  fournisseur: FournisseurSms,
  envoi: EnvoiSms,
  delaiMs: number = DELAI_SMS_MS,
): Promise<{ readonly coutAriary: number }> {
  let resultat: { readonly reference: string; readonly coutAriary: number };
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  try {
    resultat = await Promise.race([
      fournisseur.envoyer(envoi),
      new Promise<never>((_, rejeter) => {
        minuterie = setTimeout(() => rejeter(new Error('délai dépassé')), delaiMs);
      }),
    ]);
  } catch (e) {
    await db.notificationSms.create({
      data: { msisdn: envoi.msisdn, operator: fournisseur.nom, status: 'failed' },
    });
    mesurer(EVENEMENTS.smsEchec, { operateur: fournisseur.nom });
    throw new EchecSms(e instanceof Error ? e.message : String(e));
  } finally {
    if (minuterie !== undefined) clearTimeout(minuterie);
  }
  await db.notificationSms.create({
    data: {
      msisdn: envoi.msisdn,
      operator: fournisseur.nom,
      status: fournisseur.reel ? 'sent' : 'pending',
      costAriary: resultat.coutAriary,
      reference: resultat.reference,
    },
  });
  return { coutAriary: resultat.coutAriary };
}
