/**
 * Le hook de la vérification — F0.6
 *
 * Comme `useAuthOtp`, il n'est ni web ni natif : `react` n'est pas un moteur
 * de rendu. Les transitions vivent dans `verification-flow.ts`, pures ; ce
 * fichier n'ajoute que ce qui a besoin du temps et du réseau.
 *
 * **Le problème que ce hook existe pour résoudre.** La vérification est le
 * seul parcours du produit qui SORT de l'application : on ouvre un navigateur,
 * on y passe une à trois minutes, et on revient. Pendant ce temps l'écran n'a
 * rien appris, et le verdict, lui, n'arrive pas par le retour de la personne —
 * il arrive par un webhook, côté serveur, quelques secondes plus tard. Trois
 * moments doivent donc redemander l'état, et aucun ne suffit seul :
 *
 *   1. **le retour au premier plan** — le cas nominal, celui du retour de
 *      navigateur ;
 *   2. **le retour du réseau** — on est rentré dans une zone couverte ;
 *   3. **une boucle courte** tant que le dossier est en cours — le verdict peut
 *      tomber pendant qu'on regarde l'écran, et un dossier qui ne bouge pas
 *      pendant une minute fait douter du produit.
 *
 * La boucle s'arrête dès que le dossier est décidé. Un écran de statut qui
 * continue d'interroger un dossier vérifié dépense de la batterie et des
 * données pour apprendre ce qu'il sait déjà.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { verification } from '@jp/contracts';

import { Offline } from './api.js';
import type { VerificationClient } from './verification-api.js';
import {
  canDeposit,
  canRetry,
  initialVerificationState,
  normalizeMsisdn,
  reduceVerification,
  viewOf,
  type DepositFailure,
  type VerificationState,
  type VerificationView,
} from './verification-flow.js';

function failureFrom(error: unknown): DepositFailure {
  const e = error as { code?: unknown; message?: unknown };
  return {
    code: typeof e?.code === 'string' ? e.code : 'INDISPONIBLE',
    message: typeof e?.message === 'string' ? e.message : '',
  };
}

/** Voir `NetworkSubscription` de `hook.ts` : injecté, parce qu'aucune API n'existe des deux côtés. */
export type ForegroundSubscription = (onForeground: () => void) => () => void;

/**
 * Le pas de la boucle, en millisecondes.
 *
 * Cinq secondes en usage normal : assez court pour que le verdict paraisse
 * instantané, assez long pour ne pas marteler l'API. **Trente en économie de
 * données** — la personne a dit qu'elle comptait ses mégaoctets, et douze
 * requêtes par minute sur un forfait prépayé ne sont pas neutres. Le verdict
 * arrive alors avec jusqu'à trente secondes de retard, ce qui est le prix
 * annoncé de la préférence.
 */
export const POLL_MS = 5_000;
export const POLL_MS_DATA_SAVER = 30_000;

export interface VerificationOptions {
  readonly client: Pick<VerificationClient, 'deposit' | 'status' | 'retry'>;
  readonly subscribeNetwork?: (evenements: {
    readonly onOffline: () => void;
    readonly onOnline: () => void;
  }) => () => void;
  /** Appelée au retour de l'application au premier plan. */
  readonly subscribeForeground?: ForegroundSubscription;
  /** `POLL_MS` par défaut ; l'application passe `POLL_MS_DATA_SAVER` si besoin. */
  readonly pollMs?: number;
  /**
   * Ouvre le parcours du prestataire. L'application décide comment — navigateur
   * système sur mobile, `location.assign` sur le web.
   *
   * **Le hook ne garde pas l'URL après l'appel** *(`providerUrlForgotten`)* :
   * c'est un droit au porteur, et un état React finit dans un rapport de plantage.
   */
  readonly openProvider?: (url: string) => void;
}

export function useVerification(options: VerificationOptions) {
  const [state, dispatch] = useReducer(reduceVerification, undefined, initialVerificationState);
  const [now, setNow] = useState(() => Date.now());

  // Lues à TRAVERS une référence : un objet d'options recréé à chaque rendu
  // réabonnerait le réseau à chaque frappe. Même piège qu'en F0.1.
  const ref = useRef(options);
  ref.current = options;

  const refresh = useCallback(async () => {
    try {
      const status = await ref.current.client.status();
      dispatch({ type: 'statusLoaded', status });
    } catch (error) {
      if (error instanceof Offline) dispatch({ type: 'wentOffline' });
      else dispatch({ type: 'failed', failure: failureFrom(error) });
    }
  }, []);

  // ── Le premier chargement ─────────────────────────────────────────────────
  useEffect(() => {
    void refresh();
  }, [refresh]);

  // ── Le réseau, écouté plutôt que deviné ───────────────────────────────────
  useEffect(() => {
    const abonner = ref.current.subscribeNetwork;
    if (!abonner) return undefined;
    return abonner({
      onOffline: () => dispatch({ type: 'wentOffline' }),
      onOnline: () => {
        dispatch({ type: 'cameOnline' });
        // Redemander TOUT DE SUITE, sans attendre le prochain tour de boucle :
        // le verdict a pu tomber pendant la coupure.
        void refresh();
      },
    });
  }, [refresh]);

  // ── Le retour au premier plan — le cas du retour de navigateur ────────────
  useEffect(() => {
    const abonner = ref.current.subscribeForeground;
    if (!abonner) return undefined;
    return abonner(() => void refresh());
  }, [refresh]);

  // ── La boucle courte, et seulement tant qu'elle sert ──────────────────────
  const enCours = state.status?.statut === 'en_cours';
  useEffect(() => {
    // Hors ligne, la boucle est inutile : chaque tour échouerait et
    // réécrirait le même état. On reprend au retour du réseau, ci-dessus.
    if (!enCours || state.offline) return undefined;
    const pas = ref.current.pollMs ?? POLL_MS;
    const t = setInterval(() => {
      setNow(Date.now());
      void refresh();
    }, pas);
    return () => clearInterval(t);
  }, [enCours, state.offline, refresh]);

  // ── L'horloge du seuil de cinq minutes ────────────────────────────────────
  //
  // Séparée de la boucle réseau, et à un rythme plus lent : le passage de
  // « attente » à « attente longue » est une question d'affichage, il n'a pas
  // besoin d'une requête. Sans elle, un écran ouvert sans interruption
  // resterait sur la phrase courte au-delà de la cinquième minute.
  useEffect(() => {
    if (!enCours) return undefined;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, [enCours]);

  const openProvider = useCallback((url: string) => {
    ref.current.openProvider?.(url);
    dispatch({ type: 'providerUrlForgotten' });
  }, []);

  const deposit = useCallback(async () => {
    dispatch({ type: 'submitStarted' });
    try {
      const reponse = await ref.current.client.deposit({
        // Le serveur reçoit les dix chiffres, jamais les espaces de l'affichage.
        msisdn: normalizeMsisdn(state.msisdn),
        nomTitulaire: state.holder.trim(),
      });
      dispatch({ type: 'sessionOpened', url: reponse.url });
      return reponse.url;
    } catch (error) {
      if (error instanceof Offline) dispatch({ type: 'wentOffline' });
      else dispatch({ type: 'failed', failure: failureFrom(error) });
      return null;
    }
  }, [state.msisdn, state.holder]);

  const retry = useCallback(async () => {
    dispatch({ type: 'submitStarted' });
    try {
      const reponse = await ref.current.client.retry();
      dispatch({ type: 'sessionOpened', url: reponse.url });
      return reponse.url;
    } catch (error) {
      if (error instanceof Offline) dispatch({ type: 'wentOffline' });
      else dispatch({ type: 'failed', failure: failureFrom(error) });
      return null;
    }
  }, []);

  const view: VerificationView | null = useMemo(
    () => viewOf(state.status, now),
    [state.status, now],
  );

  return useMemo(
    () =>
      ({
        state,
        view,
        now,
        dispatch,
        refresh,
        deposit,
        retry,
        openProvider,
        canDeposit: canDeposit(state),
        canRetry: canRetry(state.status),
      }) as const,
    [state, view, now, refresh, deposit, retry, openProvider],
  );
}

export type Verification = ReturnType<typeof useVerification>;
export type { VerificationState, VerificationView };
export type { verification as VerificationContract };
