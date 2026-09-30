/**
 * F1.10 (revue) — la logique pure du suivi d'une réservation à l'écran,
 * sortie des hooks pour être éprouvée sans React.
 */
import type { reservation } from '@jp/contracts';

/**
 * Les réponses arrivent dans le désordre (une relecture lente partie avant
 * une annulation rapide). Chaque requête reçoit un numéro ; seule la réponse
 * de la DERNIÈRE requête partie est appliquée — une réponse plus ancienne
 * écraserait un état plus récent (« active » après « annulée »).
 */
export class SuiviReponses {
  private dernier = 0;

  /** À appeler au départ d'une requête ; renvoie son numéro. */
  demander(): number {
    this.dernier += 1;
    return this.dernier;
  }

  /** Vrai si la réponse de la requête `n` doit être appliquée. */
  accepter(n: number): boolean {
    return n === this.dernier;
  }
}

/**
 * Dans combien de millisecondes relire : à l'échéance calculée depuis la
 * réception (plus une demi-seconde, pour que le serveur ait expiré), ou
 * `null` si rien n'expire (en file, suspendue, terminée). Le serveur dit
 * « expirée », l'écran ne fait que redemander au bon moment.
 */
export function delaiAvantRelecture(
  r: reservation.Reservation,
  recuMs: number,
  maintenantMs: number,
): number | null {
  if (r.status !== 'active' || r.suspended || r.remainingS === null) return null;
  return Math.max(0, recuMs + r.remainingS * 1000 + 500 - maintenantMs);
}
