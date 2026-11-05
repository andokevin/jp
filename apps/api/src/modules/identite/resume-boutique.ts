/**
 * Le résumé de boutique côté serveur — F0.7, spec technique D1 à D3
 *
 * **La seule porte par laquelle une boutique sort de l'API.** Tout module qui
 * affiche une boutique — catalogue, direct, contenu, commande — sélectionne
 * avec `SELECT_RESUME_BOUTIQUE` et projette avec `resumeBoutique`. Il ne lit
 * jamais `verificationStatus` lui-même : c'est ce que garde le test
 * `fuite-statut-boutique.test.ts`.
 *
 * Deux raisons d'avoir une porte unique :
 *
 * - **Le statut brut ne sort pas** *(D2)*. « Refusée » ou « en attente » sont
 *   des informations sur la démarche d'une personne ; le client ne reçoit que
 *   `verifiee: boolean`.
 * - **Pas de requête par vignette** *(D3)*. Le `select` est un objet, donc il
 *   se pose dans le `findMany` d'une liste ou dans l'`include` d'une relation :
 *   le badge arrive avec la boutique, dans la même requête.
 */
import { shop as contrat } from '@jp/contracts';
import { Prisma } from '../../genere/prisma/client.js';

/** Les colonnes nécessaires — et rien de plus. */
export const SELECT_RESUME_BOUTIQUE = {
  id: true,
  name: true,
  slug: true,
  logoUrl: true,
  verificationStatus: true,
} as const satisfies Prisma.ShopSelect;

/** Une ligne sélectionnée avec `SELECT_RESUME_BOUTIQUE`. */
export type LigneResumeBoutique = Prisma.ShopGetPayload<{ select: typeof SELECT_RESUME_BOUTIQUE }>;

/**
 * La projection. Elle délègue à `toShopSummary` (`@jp/contracts`) : la règle
 * « badge ⇔ `verified` » ne s'écrit qu'à un endroit, partagé avec les clients.
 */
export function resumeBoutique(ligne: LigneResumeBoutique): contrat.ShopSummary {
  return contrat.toShopSummary(ligne);
}

/**
 * Lot R — les colonnes que lit `encaissementOuvert` : un autre module les
 * sélectionne par cette constante, sans jamais nommer le statut brut (F0.7).
 */
export const SELECT_ENCAISSEMENT = {
  verificationStatus: true,
  mobileMoneyMsisdn: true,
} as const satisfies Prisma.ShopSelect;

/**
 * Données de démonstration seulement (`pnpm db:demo`) : pose une boutique
 * vérifiée avec son numéro, comme le ferait l'équipe après la vérification
 * d'identité (F0.6). Refusé en production : là, seule la vérification réelle
 * ouvre l'encaissement.
 */
export async function verifierPourDemo(
  db: Prisma.TransactionClient,
  shopId: string,
  msisdn: string,
): Promise<void> {
  if (process.env['NODE_ENV'] === 'production') {
    throw new Error('verifierPourDemo est refusé en production.');
  }
  await db.shop.update({
    where: { id: shopId },
    data: { verificationStatus: 'verified', mobileMoneyMsisdn: msisdn },
  });
}

/**
 * F1.15 (RA-3) — la boutique peut-elle encaisser ? Vérifiée ET un numéro
 * Mobile Money posé. La règle lit le statut brut : elle vit donc ici, et
 * les autres modules n'en reçoivent que le booléen.
 */
export function encaissementOuvert(ligne: {
  readonly verificationStatus: LigneResumeBoutique['verificationStatus'];
  readonly mobileMoneyMsisdn: string | null;
}): boolean {
  return ligne.verificationStatus === 'verified' && ligne.mobileMoneyMsisdn !== null;
}

/**
 * La même règle en SQL, pour une requête qui joint `shop` sous l'alias
 * `alias` (le moteur de réservation la lit sous le verrou de la variante).
 */
export function encaissementOuvertSql(alias: string): Prisma.Sql {
  if (!/^[a-z_]+$/.test(alias)) throw new Error(`alias SQL invalide : ${alias}`);
  const a = Prisma.raw(alias);
  return Prisma.sql`(${a}.verification_status = 'verified' AND ${a}.mobile_money_msisdn IS NOT NULL)`;
}
