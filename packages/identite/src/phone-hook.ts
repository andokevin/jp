/**
 * F0.16 — le hook du champ téléphone. Les règles sont dans `phone-flow.ts` ;
 * ici : charger au montage, envoyer, vérifier, et une horloge pour le décompte.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { phone as contrat } from '@jp/contracts';

import { Offline } from './api.js';
import { ApiRequestFailed } from './http.js';
import type { PhoneClient } from './phone-api.js';
import {
  canSendPhone,
  canSkipPhone,
  canVerifyPhone,
  initialPhoneState,
  phoneCode,
  reducePhone,
  skipCountdownS,
  type PhoneFailure,
} from './phone-flow.js';

export interface PhoneOptions {
  readonly client: Pick<PhoneClient, 'state' | 'submit' | 'verify'>;
  readonly offlineMessage: string;
}

function failureOf(e: unknown, offlineMessage: string): PhoneFailure {
  if (e instanceof Offline) return { code: 'HORS_LIGNE', message: offlineMessage };
  if (e instanceof ApiRequestFailed) {
    return {
      code: e.body?.code ?? 'INDISPONIBLE',
      message: e.body?.message ?? '',
      ...(e.retryAfterS !== undefined ? { retryAfterS: e.retryAfterS } : {}),
    };
  }
  return { code: 'INDISPONIBLE', message: '' };
}

export function usePhoneVerification(options: PhoneOptions) {
  const [state, dispatch] = useReducer(reducePhone, initialPhoneState);
  const [now, setNow] = useState(() => Date.now());
  const opts = useRef(options);
  opts.current = options;
  const courant = useRef(state);
  courant.current = state;
  const vivant = useRef(true);
  useEffect(() => {
    vivant.current = true;
    return () => {
      vivant.current = false;
    };
  }, []);

  useEffect(() => {
    void opts.current.client.state().then(
      (s) => vivant.current && dispatch({ type: 'loaded', state: s }),
      () => vivant.current && dispatch({ type: 'load-failed' }),
    );
  }, []);

  // L'horloge ne bat que pendant le décompte (ou un refus de débit).
  const bat = state.step === 'code-sent' || state.rateLimitedUntil !== null;
  useEffect(() => {
    if (!bat) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [bat]);

  const send = useCallback(async () => {
    const s = courant.current;
    if (!canSendPhone(s, Date.now())) return;
    const numero = contrat.normaliserTelephone(s.input);
    if (numero === null) return;
    dispatch({ type: 'send-start' });
    try {
      const sent = await opts.current.client.submit(numero);
      if (vivant.current) dispatch({ type: 'sent', sent, now: Date.now() });
    } catch (e) {
      if (vivant.current) {
        dispatch({
          type: 'failed',
          failure: failureOf(e, opts.current.offlineMessage),
          now: Date.now(),
        });
      }
    }
  }, []);

  const verify = useCallback(async () => {
    const s = courant.current;
    if (!canVerifyPhone(s)) return;
    dispatch({ type: 'send-start' });
    try {
      const v = await opts.current.client.verify(phoneCode(s));
      if (vivant.current) dispatch({ type: 'verified', state: v });
    } catch (e) {
      if (vivant.current) {
        dispatch({
          type: 'failed',
          failure: failureOf(e, opts.current.offlineMessage),
          now: Date.now(),
        });
      }
    }
  }, []);

  return useMemo(
    () => ({
      state,
      now,
      dispatch,
      send,
      verify,
      skip: () => dispatch({ type: 'skip' }),
      canSend: canSendPhone(state, now),
      canVerify: canVerifyPhone(state),
      canSkip: canSkipPhone(state, now),
      countdownS: skipCountdownS(state, now),
    }),
    [state, now, send, verify],
  );
}

export type UsePhoneVerification = ReturnType<typeof usePhoneVerification>;
