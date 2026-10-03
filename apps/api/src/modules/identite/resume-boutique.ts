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
import type { Prisma } from '../../genere/prisma/client.js';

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
