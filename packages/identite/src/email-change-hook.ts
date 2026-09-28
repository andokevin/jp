/**
 * F0.15 — le hook « Changer mon email ». Les règles sont dans
 * `email-change-flow.ts` ; ici, le réseau : charger au montage, puis un geste
 * par pas. Le bouton principal fait « ce que le pas demande » (`submit`).
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';

import { Offline } from './api.js';
import type { EmailChangeClient } from './email-change-api.js';
import {
  canResendEmailChange,
  canSubmitEmailChange,
  emailChangeCode,
  initialEmailChangeState,
  reduceEmailChange,
  type EmailChangeFailure,
} from './email-change-flow.js';
import { ApiRequestFailed } from './http.js';

export interface EmailChangeOptions {
  readonly client: Pick<EmailChangeClient, 'state' | 'start' | 'verifyOld' | 'setNew' | 'confirm'>;
  /** Appelé après la bascule, avec la nouvelle adresse (pour la ranger sur l'appareil). */
  readonly onChanged?: (email: string) => void;
}

/** Un échec lisible : le code et le message du serveur, `Retry-After` d'un 429. */
function failureOf(e: unknown, offlineMessage: string): EmailChangeFailure {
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

export function useEmailChange(options: EmailChangeOptions & { readonly offlineMessage: string }) {
  const [state, dispatch] = useReducer(reduceEmailChange, initialEmailChangeState);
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

  // Une horloge qui bat pendant un décompte (renvoi, débit), et seulement alors.
  useEffect(() => {
    const echeance = Math.max(state.resendAllowedAt ?? 0, state.rateLimitedUntil ?? 0);
    if (echeance <= Date.now()) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [state.resendAllowedAt, state.rateLimitedUntil]);

  const reload = useCallback(async () => {
    dispatch({ type: 'load-start' });
    try {
      const s = await opts.current.client.state();
      if (vivant.current) dispatch({ type: 'loaded', state: s });
    } catch {
      if (vivant.current) dispatch({ type: 'load-failed' });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** Un geste réseau : pas deux à la fois, rien après démontage. */
  const geste = useCallback(async (f: () => Promise<void>) => {
    if (courant.current.pending) return;
    dispatch({ type: 'send-start' });
    try {
      await f();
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

  const send = useCallback(
    (quoi: 'old' | 'new') =>
      geste(async () => {
        const c = opts.current.client;
        const sent =
          quoi === 'old' ? await c.start() : await c.setNew(courant.current.newEmail.trim());
        if (vivant.current) dispatch({ type: 'sent', sent, now: Date.now() });
      }),
    [geste],
  );

  const submit = useCallback(() => {
    const s = courant.current;
    if (!canSubmitEmailChange(s, Date.now())) return;
    if (s.step === 'start') void send('old');
    else if (s.step === 'new') void send('new');
    else if (s.step === 'old-code') {
      void geste(async () => {
        await opts.current.client.verifyOld(emailChangeCode(s));
        if (vivant.current) dispatch({ type: 'old-verified' });
      });
    } else if (s.step === 'new-code') {
      void geste(async () => {
        const { email } = await opts.current.client.confirm(emailChangeCode(s));
        if (vivant.current) dispatch({ type: 'done', email });
        opts.current.onChanged?.(email);
      });
    }
  }, [geste, send]);

  /** Renvoyer : au pas 1 on recommence (un code neuf), au pas 3 on renvoie à la même adresse. */
  const resend = useCallback(() => {
    const s = courant.current;
    if (!canResendEmailChange(s, Date.now())) return;
    void send(s.step === 'old-code' ? 'old' : 'new');
  }, [send]);

  return useMemo(
    () => ({
      state,
      now,
      dispatch,
      reload,
      submit,
      resend,
      canSubmit: canSubmitEmailChange(state, now),
      canResend: canResendEmailChange(state, now),
    }),
    [state, now, reload, submit, resend],
  );
}

export type UseEmailChange = ReturnType<typeof useEmailChange>;
