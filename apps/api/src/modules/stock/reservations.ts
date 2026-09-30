/**
 * Stock — le moteur de réservation (F1.10, RR-1 à RR-9, D2)
 *
 * Spec : docs/specs/F1.10-reservation.md. **Le seul endroit** qui écrit
 * `variant.reserved_quantity`. Chaque fonction prend le verrou de la
 * variante (`FOR UPDATE`) avant de lire le disponible : RB1 se joue ici.
 */
import type { reservation as contrat } from '@jp/contracts';
import type { Prisma, PrismaClient } from '../../genere/prisma/client.js';

/** Qui réserve : un compte, ou une session invitée (F0.10). Jamais les deux. */
export type Porteur =
  | { readonly userId: string; readonly guestSessionId?: undefined }
  | { readonly guestSessionId: string; readonly userId?: undefined };

export type Issue = 'creee' | 'enFile' | 'existante';

const AFAIRE = () => new Error('F1.10 — à écrire (#61)');

/** RR-1, RR-4, RR-5, RR-11 — la demande « Je prends ». */
export async function reserver(
  db: PrismaClient,
  porteur: Porteur,
  saisie: contrat.ReservationCreate,
  maintenant?: Date,
): Promise<{ readonly issue: Issue; readonly reservation: contrat.Reservation }> {
  void [db, porteur, saisie, maintenant];
  throw AFAIRE();
}

/** Lire sa réservation — et l'expirer si elle est échue (RR-7). */
export async function lire(
  db: PrismaClient,
  porteur: Porteur,
  id: string,
  maintenant?: Date,
): Promise<contrat.Reservation> {
  void [db, porteur, id, maintenant];
  throw AFAIRE();
}

/** Annuler sa réservation, active ou en file (RR-6). */
export async function annuler(
  db: PrismaClient,
  porteur: Porteur,
  id: string,
  maintenant?: Date,
): Promise<contrat.Reservation> {
  void [db, porteur, id, maintenant];
  throw AFAIRE();
}

/** D4 — une passe du travail d'expiration. Renvoie le nombre expiré. */
export async function expirerEchues(
  db: PrismaClient,
  maintenant?: Date,
  limite?: number,
): Promise<number> {
  void [db, maintenant, limite];
  throw AFAIRE();
}

/** RR-8 — figer le temps (attente opérateur de paiement, coupure). */
export async function suspendre(
  tx: Prisma.TransactionClient,
  id: string,
  maintenant?: Date,
): Promise<void> {
  void [tx, id, maintenant];
  throw AFAIRE();
}

/** RR-8 — reprendre : l'échéance est repoussée de l'écart exact. */
export async function reprendre(
  tx: Prisma.TransactionClient,
  id: string,
  maintenant?: Date,
): Promise<void> {
  void [tx, id, maintenant];
  throw AFAIRE();
}

/** RR-9 — le paiement a réussi : la réservation devient une vente. */
export async function consommer(
  tx: Prisma.TransactionClient,
  id: string,
  auteurId: string | null,
): Promise<void> {
  void [tx, id, auteurId];
  throw AFAIRE();
}
