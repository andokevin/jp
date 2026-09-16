/**
 * Le hook de « Appareils connectés » — F0.2
 *
 * Mince, comme les deux autres : les transitions vivent dans `appareils.ts`.
 * Ne restent ici que les trois appels, l'écoute du réseau, et **le tri des
 * échecs** — qui est le seul endroit où ce hook décide quelque chose.
 *
 * Quatre issues, et elles ne se racontent pas pareil :
 *
 *   · `Offline` — rien n'est parti. On garde la liste à l'écran et on le dit.
 *   · `REVERIFICATION_REQUISE` — il manque une preuve, pas une session.
 *     L'action attend, l'écran de preuve s'ouvre, et le rejeu suit.
 *   · `SessionRevoquee` — la session est morte : ce n'est plus l'affaire de
 *     cet écran, l'application repart à la connexion.
 *   · le reste — une erreur métier, affichée telle quelle : son message est
 *     déjà traduit par le serveur.
 */
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { auth } from '@jp/contracts';

import { Offline } from './api.js';
import { SessionRevoquee, type ClientApi } from './client.js';
import { estReverificationRequise } from './codes.js';
import type { NetworkSubscription } from './hook.js';
import type { Failure } from './flow.js';
import {
  cheminRevocation,
  initialDevicesState,
  reduceDevices,
  type ActionAppareil,
  type DevicesState,
} from './appareils.js';

function failureFrom(error: unknown): Failure {
  const e = error as { code?: unknown; message?: unknown };
  return {
    code: typeof e?.code === 'string' ? e.code : 'INDISPONIBLE',
    message: typeof e?.message === 'string' ? e.message : '',
  };
}

export interface DevicesOptions {
  readonly client: Pick<ClientApi, 'lire' | 'appeler'>;
  readonly subscribeNetwork?: NetworkSubscription;
  /** La session est morte — l'application repart à la connexion, avec ce motif. */
  readonly onSessionPerdue?: (motif: 'perimee' | 'reutilisation') => void;
}

export function useAppareils(options: DevicesOptions) {
  const [state, dispatch] = useReducer(reduceDevices, undefined, initialDevicesState);

  const ref = useRef(options);
  ref.current = options;

  /** Le tri des échecs, écrit UNE fois pour les trois appels. */
  const traiterEchec = useCallback((error: unknown) => {
    if (error instanceof Offline) {
      dispatch({ type: 'wentOffline' });
      return;
    }
    if (error instanceof SessionRevoquee) {
      ref.current.onSessionPerdue?.(error.motif);
      return;
    }
    if (estReverificationRequise(error)) {
      dispatch({ type: 'proofRequired' });
      return;
    }
    dispatch({ type: 'failed', failure: failureFrom(error) });
  }, []);

  const charger = useCallback(async () => {
    dispatch({ type: 'loadStarted' });
    try {
      const brut = await ref.current.client.lire('/identite/sessions');
      const r = auth.SessionsResponseSchema.parse(brut);
      dispatch({ type: 'loaded', sessions: r.sessions });
    } catch (error) {
      traiterEchec(error);
    }
  }, [traiterEchec]);

  useEffect(() => {
    void charger();
  }, [charger]);

  useEffect(() => {
    const abonner = ref.current.subscribeNetwork;
    if (!abonner) return undefined;
    return abonner({
      onOffline: () => dispatch({ type: 'wentOffline' }),
      onOnline: () => dispatch({ type: 'cameOnline' }),
    });
  }, []);

  const executer = useCallback(
    async (action: ActionAppareil) => {
      try {
        const brut = await ref.current.client.appeler('DELETE', cheminRevocation(action));
        // Couper UN appareil rend 204, sans corps : le nombre est connu
        // d'avance. « Tout déconnecter » rend le compte, et l'écran en a
        // besoin — sans lui, l'action ne montre rien quand il n'y avait rien
        // à couper.
        const nombre =
          action.type === 'un' ? 1 : auth.RevokeAllResponseSchema.parse(brut).revoquees;
        dispatch({ type: 'revoked', action, nombre });
      } catch (error) {
        traiterEchec(error);
      }
    },
    [traiterEchec],
  );

  /** Ouvre le dialogue. Rien n'est envoyé tant qu'on n'a pas confirmé. */
  const demander = useCallback((action: ActionAppareil) => {
    dispatch({ type: 'askConfirm', action });
  }, []);

  const annuler = useCallback(() => dispatch({ type: 'cancelConfirm' }), []);

  const confirmer = useCallback(() => {
    const action = state.confirmation;
    if (!action) return;
    dispatch({ type: 'revokeStarted', action });
    void executer(action);
  }, [state.confirmation, executer]);

  /** La preuve vient d'être acceptée : on rejoue EXACTEMENT ce qui avait été demandé. */
  const preuveFaite = useCallback(() => {
    const action = state.proof;
    if (!action) return;
    dispatch({ type: 'proofDone' });
    void executer(action);
  }, [state.proof, executer]);

  const preuveAnnulee = useCallback(() => dispatch({ type: 'proofCancelled' }), []);
  const masquerBanniere = useCallback(() => dispatch({ type: 'dismissBanner' }), []);

  return {
    state,
    demander,
    annuler,
    confirmer,
    preuveFaite,
    preuveAnnulee,
    masquerBanniere,
    recharger: charger,
  } as const;
}

export type Appareils = ReturnType<typeof useAppareils>;
export type { DevicesState };
