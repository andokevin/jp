/**
 * F1.10 — une réservation vue de l'écran : prendre, relire, annuler,
 * reprendre. L'écran de F1.15 (« Je prends ») s'en servira tel quel.
 *
 * Relecture (c'est le serveur qui dit « expirée », jamais l'écran) :
 * - toutes les 15 s tant qu'elle est active ou en file ;
 * - à l'échéance calculée (revue : le minuteur arrivé à zéro redemande) ;
 * - au retour au premier plan (revue : téléphone en veille, minuteurs
 *   JavaScript arrêtés — l'état affiché est périmé).
 * Chaque réponse est rangée avec son instant de réception ; une réponse plus
 * ancienne que la dernière requête partie est jetée (`SuiviReponses`).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { reservation } from '@jp/contracts';

import type { ClientReservation } from '../api.js';
import { delaiAvantRelecture, SuiviReponses } from '../suivi.js';
import { horlogeMs } from './useMinuteur.js';

export const RELECTURE_MS = 15_000;

/** L'issue d'une demande, telle que la feuille la lit (`feuille.issue`). */
export type Issue =
  | { readonly ok: true; readonly reservation: reservation.Reservation }
  | { readonly ok: false; readonly erreur: unknown };

interface Vue {
  readonly r: reservation.Reservation;
  readonly recuMs: number;
}

export function useReservation(client: ClientReservation) {
  const [vue, setVue] = useState<Vue | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);
  const suivi = useRef(new SuiviReponses());

  /**
   * Une requête ; sa réponse n'est appliquée que si elle est la dernière.
   * F1.15 — rend aussi l'issue à l'appelant : la feuille « Je prends » en
   * tire son étape (réservée, file, rupture…), la réponse du serveur décide.
   */
  const demander = useCallback(
    async (f: () => Promise<reservation.Reservation>, visible: boolean): Promise<Issue> => {
      const n = suivi.current.demander();
      if (visible) {
        setEnCours(true);
        setErreur(null);
      }
      try {
        const r = await f();
        if (suivi.current.accepter(n)) setVue({ r, recuMs: horlogeMs() });
        return { ok: true, reservation: r };
      } catch (e) {
        if (visible && suivi.current.accepter(n)) setErreur(e);
        return { ok: false, erreur: e };
      } finally {
        if (visible) setEnCours(false);
      }
    },
    [],
  );

  const id = vue?.r.id;
  const prendre = useCallback(
    (saisie: reservation.ReservationCreate) => demander(() => client.reserver(saisie), true),
    [client, demander],
  );
  const relire = useCallback(() => {
    if (id) void demander(() => client.lire(id), false);
  }, [client, demander, id]);
  const annuler = useCallback(() => {
    if (id) void demander(() => client.annuler(id), true);
  }, [client, demander, id]);

  const vivante = vue?.r.status === 'active' || vue?.r.status === 'queued';

  // Toutes les 15 s.
  useEffect(() => {
    if (!vivante) return;
    const t = setInterval(relire, RELECTURE_MS);
    return () => clearInterval(t);
  }, [vivante, relire]);

  // À l'échéance.
  useEffect(() => {
    if (!vue) return;
    const delai = delaiAvantRelecture(vue.r, vue.recuMs, horlogeMs());
    if (delai === null) return;
    const t = setTimeout(relire, delai);
    return () => clearTimeout(t);
  }, [vue, relire]);

  // Au retour au premier plan.
  useEffect(() => {
    if (!vivante) return;
    const abonnement = AppState.addEventListener('change', (etat) => {
      if (etat === 'active') relire();
    });
    return () => abonnement.remove();
  }, [vivante, relire]);

  return {
    reservation: vue?.r ?? null,
    recuMs: vue?.recuMs ?? 0,
    prendre,
    relire,
    annuler,
    enCours,
    erreur,
  };
}
