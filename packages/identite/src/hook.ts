/**
 * Le hook du parcours — F0.1
 *
 * **Il n'est ni web ni natif.** `useReducer`, `useEffect` et `useRef` viennent
 * de `react`, qui n'est pas un moteur de rendu : `react-dom` et `react-native`
 * le sont. Le même hook pilote donc les deux écrans, et les trois pièges
 * ci-dessous ne sont résolus qu'une fois.
 *
 * Mince par construction : les transitions vivent dans `parcours.ts`, pur et
 * testé sans navigateur. Ce fichier n'ajoute que ce qui a besoin du temps qui
 * passe et du réseau — l'horloge du décompte, les appels, l'écoute de la
 * connexion.
 *
 * L'auto-vérification au sixième chiffre vient d'EP00 §4 : le code est la
 * seule saisie dont on sait qu'elle est finie au caractère près, donc demander
 * un appui de plus est un péage. Le bouton reste néanmoins présent — il porte
 * l'état de chargement, et une personne au clavier doit pouvoir valider
 * elle-même.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { auth } from '@jp/contracts';

import { Offline, type IdentityClient } from './api.js';
import { assembledCode } from './otp-boxes.js';
import { sharedRequestCache } from './request-cache.js';
import {
  initialState,
  canSubmit,
  canResend,
  isRateLimited,
  reduce,
  shouldAutoVerify,
  type FlowState,
  type Failure,
} from './flow.js';

/** L'enveloppe d'error du serveur, telle qu'elle arrive. */
function failureFrom(error: unknown): Failure {
  const e = error as { code?: unknown; message?: unknown; retryAfterS?: unknown };
  return {
    code: typeof e?.code === 'string' ? e.code : 'INDISPONIBLE',
    message: typeof e?.message === 'string' ? e.message : '',
    ...(typeof e?.retryAfterS === 'number' ? { retryAfterS: e.retryAfterS } : {}),
  };
}

/**
 * F0.14 (RD-6) — l'échéance du prochain envoi, rangée sur l'appareil pour
 * survivre à la fermeture de l'application. Une adresse à la fois : la
 * dernière. L'application fournit le magasin ; le hook décide quoi y mettre.
 */
export interface ResendDeadlineStore {
  read(email: string): Promise<number | null>;
  write(email: string, at: number): Promise<void>;
}

/**
 * La seule chose que le hook ne sait pas faire seul : savoir que le réseau
 * vient de tomber **sans avoir rien demandé**.
 *
 * Le web écoute les événements `online`/`offline` de la fenêtre ; React Native
 * passerait NetInfo. Rien de tout cela n'existe des deux côtés, donc c'est
 * injecté. Omettre l'abonnement reste correct : une coupure se découvre alors
 * au premier appel qui échoue, le client lève `Offline` et le réducteur
 * bascule pareil. On perd la détection AVANT le geste, pas la bascule.
 */
export type NetworkSubscription = (evenements: {
  readonly onOffline: () => void;
  readonly onOnline: () => void;
}) => () => void;

export interface FlowOptions {
  /** Construit par l'application — c'est elle qui connaît l'URL de base. */
  readonly client: Pick<IdentityClient, 'requestCode' | 'verifyCode' | 'updateProfile'>;
  readonly subscribeNetwork?: NetworkSubscription;
  /**
   * Appelé une fois la session ouverte ET le prénom connu.
   *
   * Reçoit la réponse ENTIÈRE, pas le seul jeton : `expireLe` en fait partie,
   * et sans lui l'appareil ne peut pas ranger la session — `ouvrirSession`
   * de `noyau/session.ts` réclame les deux. Une signature qui ne passait que
   * le jeton obligeait l'appelant à redemander au serveur ce qu'il venait de
   * recevoir, ou à inventer une échéance.
   */
  readonly onSession?: (session: auth.SessionResponse) => void;
  /**
   * Fire `verifyCode` automatically when the sixth digit lands (EP00 §4).
   *
   * Defaults to `true` — the historical behaviour. Set to `false` from mobile
   * when the user has opted into data-saving mode : one silent request per
   * OTP attempt matters on a metered connection. The submit button remains
   * available so the user can still validate herself.
   */
  readonly autoVerifyOnComplete?: boolean;
  /**
   * F0.10 (RI-4) — le jeton invité à joindre à la vérification du code, lu AU
   * MOMENT de l'envoi : un « Je prends » fait pendant que l'écran était ouvert
   * doit être repris aussi. `null` : rien à reprendre.
   */
  readonly guestToken?: () => string | null;
  /**
   * F0.10 — appelé dès que le code est vérifié, AVANT l'étape prénom. Le
   * serveur a alors consommé le jeton invité : l'appareil doit l'oublier
   * même si la personne quitte l'application sur l'écran prénom, où
   * `onSession` n'est jamais appelé (défaut trouvé en revue).
   */
  readonly onCodeVerified?: (session: auth.SessionResponse) => void;
  /** F0.14 (RD-6) — absent : le décompte vit en mémoire seulement. */
  readonly resendDeadline?: ResendDeadlineStore;
}

export function useAuthOtp(options: FlowOptions) {
  const [state, dispatch] = useReducer(reduce, undefined, initialState);
  const [now, setMaintenant] = useState(() => Date.now());

  /**
   * Les options sont lues à TRAVERS une référence, jamais mises en dépendance.
   *
   * Un appelant qui écrit `useAuthOtp({ client, subscribeNetwork: (e) => … })`
   * fabrique un objet neuf à chaque rendu. En dépendance d'effet, cet objet
   * réabonnerait le réseau à chaque frappe — et l'effet de nettoyage
   * désabonnerait juste après. Le piège est classique et silencieux : ça
   * marche, ça fuit.
   */
  const ref = useRef(options);
  ref.current = options;

  // ── La connexion, écoutée plutôt que devinée ───────────────────────────────
  useEffect(() => {
    const abonner = ref.current.subscribeNetwork;
    if (!abonner) return undefined;
    return abonner({
      onOffline: () => dispatch({ type: 'wentOffline' }),
      onOnline: () => dispatch({ type: 'cameOnline' }),
    });
  }, []);

  // ── L'horloge du décompte — une seconde, et seulement quand elle sert ──────
  // F0.14 — elle tourne aussi sur l'écran adresse tant qu'un refus de débit
  // court : la carte « Réessayez dans 0:24 » doit défiler.
  // `isRateLimited` et non « une échéance existe » : sinon l'horloge ne
  // s'arrêterait plus, l'échéance n'étant jamais remise à zéro.
  const horloge = state.step === 'code' || isRateLimited(state, now);
  useEffect(() => {
    if (!horloge) return undefined;
    // Recalage IMMÉDIAT : sans lui, l'affichage garde jusqu'à la première
    // seconde la valeur figée au montage du hook, et un code de dix minutes
    // s'annonce « 10:01 » — un minuteur qui se trompe d'un cran fait douter
    // du reste.
    setMaintenant(Date.now());
    const t = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(t);
  }, [horloge]);

  const requestCode = useCallback(async () => {
    const email = state.email.trim();

    // Cache court-terme partagé par TOUS les mounts de useAuthOtp — voir
    // `request-cache.ts`. Un hit court-circuite l'appel réseau et rejoue la
    // réponse serveur avec un décompte recalculé pour rester vrai à l'écran.
    // Pas de `submitStarted` : le spinner ne clignote pas, l'écran bascule
    // direct à l'étape « code ».
    const cached = sharedRequestCache.get(email);
    if (cached) {
      dispatch({ type: 'codeRequested', expiresInS: cached.expiresInS, now: Date.now() });
      return;
    }

    // `submitStarted` AVANT la lecture du magasin : `pending` ferme le bouton
    // pendant l'`await`, sinon un second appui (Entrée puis bouton) partait
    // aussi et revenait en 429 (défaut trouvé en revue).
    dispatch({ type: 'submitStarted' });

    // F0.14 (RD-6) — un REFUS du serveur court encore (l'application a été
    // fermée entre-temps) : on ne le sollicite pas pour se faire refuser
    // encore, on montre le décompte. `rateLimited` rend `pending` à faux.
    const rangee = await ref.current.resendDeadline?.read(email).catch(() => null);
    if (rangee && rangee > Date.now()) {
      dispatch({ type: 'rateLimited', until: rangee });
      return;
    }

    try {
      const r = await ref.current.client.requestCode(email);
      sharedRequestCache.set(email, r);
      const maintenant = Date.now();
      // Rien n'est rangé après un envoi RÉUSSI : relu plus tard, ce délai de
      // renvoi s'afficherait comme un refus que le serveur n'a jamais donné
      // (défaut trouvé en revue). Seuls les refus sont rangés.
      dispatch({ type: 'codeRequested', expiresInS: r.expiresInS, now: maintenant });
    } catch (error) {
      if (error instanceof Offline) {
        dispatch({ type: 'wentOffline' });
        return;
      }
      const failure = failureFrom(error);
      const maintenant = Date.now();
      dispatch({ type: 'failed', failure, now: maintenant });
      if (failure.retryAfterS !== undefined) {
        void ref.current.resendDeadline
          ?.write(email, maintenant + failure.retryAfterS * 1000)
          .catch(() => undefined);
      }
    }
  }, [state.email]);

  const verifyCode = useCallback(async () => {
    dispatch({ type: 'submitStarted' });
    try {
      const guestToken = ref.current.guestToken?.() ?? null;
      const session = await ref.current.client.verifyCode({
        email: state.email.trim(),
        code: assembledCode(state.boxes),
        ...(guestToken !== null ? { guestToken } : {}),
      });
      dispatch({ type: 'sessionOpened', session });
      ref.current.onCodeVerified?.(session);
      if (session.user.firstName !== null) ref.current.onSession?.(session);
    } catch (error) {
      if (error instanceof Offline) dispatch({ type: 'wentOffline' });
      else dispatch({ type: 'failed', failure: failureFrom(error) });
    }
  }, [state.email, state.boxes]);

  /**
   * Le pas du prénom — **il ne repasse PAS par le code à usage unique**.
   *
   * Ce chemin rappelait `verifyCode` avec le code que le serveur venait de
   * consommer : toute création de compte se terminait sur « Ce code a expiré »,
   * et le prénom n'arrivait jamais. Un code à usage unique est à usage unique ;
   * la session est déjà ouverte, et tout ce qui suit passe par le jeton.
   */
  const submitFirstName = useCallback(async () => {
    const session = state.session;
    // Sans session, il n'y a rien à compléter — et surtout aucun jeton à
    // présenter. Le cas n'arrive pas par l'écran, mais un `!` ici serait un
    // pari sur l'ordre des étapes.
    if (!session) return;

    dispatch({ type: 'submitStarted' });
    try {
      const profil = await ref.current.client.updateProfile(session.token, {
        firstName: state.firstName.trim(),
      });
      const prenom = profil.firstName ?? state.firstName.trim();
      dispatch({ type: 'profileUpdated', firstName: prenom });
      ref.current.onSession?.({
        ...session,
        user: { ...session.user, firstName: prenom },
      });
    } catch (error) {
      if (error instanceof Offline) dispatch({ type: 'wentOffline' });
      else dispatch({ type: 'failed', failure: failureFrom(error) });
    }
  }, [state.session, state.firstName]);

  // ── Auto-vérification au sixième chiffre (EP00 §4) ────────────────────────
  // Le garde-fou est le code lui-même : tant qu'il n'a pas changé, on ne
  // renvoie pas. Sans lui, un code refusé serait renvoyé en boucle.
  //
  // La règle métier vit dans `shouldAutoVerify` (pur, testé dans flow.test.ts).
  // Le hook n'a plus qu'à composer : la règle, l'opt-out, l'anti-rejeu.
  const lastSent = useRef<string>('');
  useEffect(() => {
    if (!shouldAutoVerify(state)) return;
    // `=== false` et non `!options.autoVerifyOnComplete` : un appelant qui
    // n'a pas passé l'option (undefined) doit garder l'auto-verify. Seul un
    // `false` explicite le désactive.
    if (ref.current.autoVerifyOnComplete === false) return;
    const code = assembledCode(state.boxes);
    if (code === lastSent.current) return;
    lastSent.current = code;
    void verifyCode();
  }, [state, verifyCode]);

  const submit = useCallback(() => {
    if (!canSubmit(state, Date.now())) return;
    if (state.step === 'email') void requestCode();
    else if (state.step === 'code') void verifyCode();
    else if (state.step === 'firstName') void submitFirstName();
  }, [state, requestCode, verifyCode, submitFirstName]);

  const resend = useCallback(() => {
    if (!canResend(state, Date.now())) return;
    lastSent.current = '';
    void requestCode();
  }, [state, requestCode]);

  return useMemo(
    () =>
      ({
        state,
        now,
        dispatch,
        submit,
        resend,
        canSubmit: canSubmit(state, now),
        canResend: canResend(state, now),
      }) as const,
    [state, now, submit, resend],
  );
}

export type Flow = ReturnType<typeof useAuthOtp>;
export type { FlowState };
