/**
 * F1.10 (RR-10) — le décompte d'une réservation, calé sur le serveur.
 *
 * Il part du `remainingS` d'une réponse et ne mesure que le temps écoulé
 * depuis SA réception (`recuMs`, horloge monotone de l'appareil, qui ne saute
 * pas quand l'heure du téléphone est réglée). Revue : l'instant de réception
 * est noté par `useReservation` avec la réponse, dans le même `setState` —
 * noté ici après coup, il décalait le premier rendu d'une seconde, et deux
 * réponses identiques ne recalaient pas.
 *
 * Le battement d'une seconde n'est demandé que par la pastille qui l'affiche :
 * l'écran autour ne se redessine pas à chaque seconde.
 */
import { useEffect, useState } from 'react';
import { reservation, type reservation as contrat } from '@jp/contracts';

export const horlogeMs = () =>
  typeof performance !== 'undefined' ? performance.now() : Date.now();

export function useMinuteur(
  r: contrat.Reservation | null,
  recuMs: number,
): contrat.EtatMinuteur | null {
  const [, battre] = useState(0);

  const actif = r?.status === 'active' && !r.suspended;
  useEffect(() => {
    if (!actif) return;
    const t = setInterval(() => battre((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [actif, r?.id]);

  if (!r || r.status !== 'active' || r.remainingS === null) return null;
  const ecouleS = (horlogeMs() - recuMs) / 1000;
  return reservation.etatMinuteur(r.remainingS, ecouleS, r.suspended);
}
