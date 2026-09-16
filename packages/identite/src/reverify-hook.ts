/**
 * Le hook de la preuve d'identité — F0.2
 *
 * Jumeau de `hook.ts` : mince par construction, parce que les transitions
 * vivent dans `reverify.ts`, pur et testé sans navigateur. Ne restent ici que
 * l'horloge du décompte, les deux appels, et l'écoute de la connexion.
 *
 * **Il passe par `ClientApi`, pas par `IdentityClient`.** Les deux routes
 * qu'il appelle exigent une session ouverte *(`exigerIdentite` côté serveur)* :
 * c'est le client authentifié qui porte le `Bearer`, et lui seul sait faire
 * tourner le jeton si l'accès a expiré au milieu de l'écran — ce qui arrive,
 * puisqu'on y reste le temps de lire ses courriels.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { auth } from '@jp/contracts';

import { Offline } from './api.js';
import type { ClientApi } from './client.js';
import { assembledCode } from './otp-boxes.js';
import type { NetworkSubscription } from './hook.js';
import {
  canResendReverify,
  canSubmitReverify,
  initialReverifyState,
  reduceReverify,
  type ReverifyState,
} from './reverify.js';
import type { Failure } from './flow.js';

function failureFrom(error: unknown): Failure {
  const e = error as { code?: unknown; message?: unknown };
  return {
    code: typeof e?.code === 'string' ? e.code : 'INDISPONIBLE',
    message: typeof e?.message === 'string' ? e.message : '',
  };
}

export interface ReverifyOptions {
  readonly client: Pick<ClientApi, 'ecrire'>;
  /** L'adresse du compte — affichée masquée, et envoyée telle quelle au serveur. */
  readonly email: string;
  /** Un compte ouvert par code ou par Google n'a pas de mot de passe *(F0.1)*. */
  readonly hasPassword: boolean;
  readonly subscribeNetwork?: NetworkSubscription;
  /** Reçoit la fin de la fenêtre de confiance — l'appelant y rejoue son action. */
  readonly onConfirmed?: (trustedUntil: number) => void;
}

export function useReverify(options: ReverifyOptions) {
  const [state, dispatch] = useReducer(reduceReverify, options.hasPassword, initialReverifyState);
  const [now, setMaintenant] = useState(() => Date.now());

  // Les options sont lues à TRAVERS une référence, jamais mises en dépendance :
  // un appelant qui construit son objet d'options en ligne en fabrique un neuf
  // à chaque frappe, et l'effet d'abonnement se rejouerait à chaque touche.
  const ref = useRef(options);
  ref.current = options;

  useEffect(() => {
    const abonner = ref.current.subscribeNetwork;
    if (!abonner) return undefined;
    return abonner({
      onOffline: () => dispatch({ type: 'wentOffline' }),
      onOnline: () => dispatch({ type: 'cameOnline' }),
    });
  }, []);

  // L'horloge ne tourne QUE sur l'étape du code — c'est la seule qui affiche
  // un décompte. Un intervalle qui battrait aussi sur l'étape du mot de passe
  // rendrait l'écran une fois par seconde pour rien.
  useEffect(() => {
    if (state.step !== 'code') return undefined;
    setMaintenant(Date.now());
    const t = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(t);
  }, [state.step]);

  /** Demande un code — bascule d'abord, pour que l'écran change tout de suite. */
  const requestCode = useCallback(async () => {
    dispatch({ type: 'submitStarted' });
    try {
      const brut = await ref.current.client.ecrire('/identite/otp/emettre', {
        email: ref.current.email,
        purpose: 'reverify',
      });
      const r = auth.OtpResponseSchema.parse(brut);
      dispatch({ type: 'codeRequested', expiresInS: r.expiresInS, now: Date.now() });
    } catch (error) {
      if (error instanceof Offline) dispatch({ type: 'wentOffline' });
      else dispatch({ type: 'failed', failure: failureFrom(error) });
    }
  }, []);

  const useCode = useCallback(() => {
    dispatch({ type: 'switchToCode' });
    void requestCode();
  }, [requestCode]);

  const submit = useCallback(async () => {
    if (!canSubmitReverify(state)) return;
    dispatch({ type: 'submitStarted' });
    try {
      // Le corps porte l'UNE ou l'AUTRE des deux preuves, jamais les deux :
      // `reverifySchema` est une union de deux objets stricts, et un corps
      // ambigu obligerait le serveur à choisir laquelle vérifier.
      const corps =
        state.step === 'password'
          ? { motDePasse: state.password }
          : { code: assembledCode(state.boxes) };
      const brut = await ref.current.client.ecrire('/identite/reverifier', corps);
      const r = auth.ReverifyResponseSchema.parse(brut);
      dispatch({ type: 'confirmed', trustedUntil: r.confianceJusquA });
      ref.current.onConfirmed?.(r.confianceJusquA);
    } catch (error) {
      if (error instanceof Offline) dispatch({ type: 'wentOffline' });
      else dispatch({ type: 'failed', failure: failureFrom(error) });
    }
  }, [state]);

  const resend = useCallback(() => {
    if (!canResendReverify(state, Date.now())) return;
    void requestCode();
  }, [state, requestCode]);

  return useMemo(
    () =>
      ({
        state,
        now,
        dispatch,
        submit,
        useCode,
        resend,
        canSubmit: canSubmitReverify(state),
        canResend: canResendReverify(state, now),
      }) as const,
    [state, now, submit, useCode, resend],
  );
}

export type Reverify = ReturnType<typeof useReverify>;
export type { ReverifyState };
