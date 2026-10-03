/**
 * Le hook « Mon compte » — F0.11
 *
 * Comme `useVerification`, il n'est ni web ni natif : `react` n'est pas un
 * moteur de rendu. Les règles vivent dans `account-flow.ts`, pures ; ce fichier
 * n'ajoute que ce qui a besoin du réseau : charger, envoyer, et **rejouer la
 * suppression après la preuve d'identité**.
 *
 * **Le rejeu est ici, et pas dans l'écran, pour une raison précise** : il doit
 * repartir avec la saisie EXACTE de la personne, sans lui faire retaper
 * « SUPPRIMER » *(design §1)*. La saisie vit dans le réducteur ; le hook la lit
 * au moment du rejeu par une référence tenue à jour à chaque rendu. Un écran
 * qui rejouerait lui-même devrait garder une copie du mot — une seconde source
 * de vérité, qui finirait par ne plus dire la même chose que le champ.
 *
 * **La preuve elle-même n'est pas ici** : c'est la brique F0.2 (`useReverify`
 * et son écran, décision D10), montée par l'application sur un 403. Ce hook
 * n'en reçoit que l'issue — `proofDone` au succès, `abandonProof` à l'abandon.
 */
import { useCallback, useEffect, useReducer, useRef } from 'react';

import type { AccountClient } from './account-api.js';
import {
  failureOf,
  initialAccountState,
  reduceAccount,
  type AccountGesture,
  type AccountState,
} from './account-flow.js';
import type { NetworkSubscription } from './hook.js';

export interface AccountOptions {
  readonly client: Pick<
    AccountClient,
    'status' | 'deactivate' | 'reactivate' | 'requestDeletion' | 'cancelDeletion'
  >;
  readonly subscribeNetwork?: NetworkSubscription;
}

export interface UseAccount {
  readonly state: AccountState;
  readonly reload: () => Promise<void>;
  readonly deactivate: () => Promise<boolean>;
  readonly reactivate: () => Promise<boolean>;
  /** Rend `true` sur un 202. Un 403 n'est PAS un échec : la modale s'ouvre. */
  readonly requestDeletion: () => Promise<boolean>;
  readonly cancelDeletion: () => Promise<boolean>;
  readonly setConfirmation: (value: string) => void;
  readonly blurConfirmation: () => void;
  /**
   * La preuve F0.2 est passée : on rejoue la suppression, avec la saisie
   * intacte. Sans effet si la personne a refermé la preuve entre-temps.
   */
  readonly proofDone: () => Promise<void>;
  readonly abandonProof: () => void;
  readonly readNotice: () => void;
}

export function useAccount(options: AccountOptions): UseAccount {
  const [state, dispatch] = useReducer(reduceAccount, initialAccountState);

  // Les options dans une référence, comme `useVerification` : l'appelant
  // construit souvent le client en ligne, un objet neuf par rendu. Dépendre de
  // lui relancerait le chargement à chaque rendu — donc un rendu de plus : une
  // boucle. Les rappels lisent toujours le client d'aujourd'hui sans en dépendre.
  const opts = useRef(options);
  opts.current = options;

  // La saisie courante, lue par le rejeu. Mise à jour à chaque rendu : c'est
  // la seule façon qu'un rappel créé une fois voie la valeur d'aujourd'hui.
  const courant = useRef(state);
  courant.current = state;

  // Aucune écriture d'état après démontage — la personne a pu quitter l'écran
  // pendant qu'une requête volait.
  const vivant = useRef(true);
  useEffect(() => {
    vivant.current = true;
    return () => {
      vivant.current = false;
    };
  }, []);

  // Le numéro du dernier geste envoyé. Une lecture partie AVANT un geste et
  // revenue APRÈS porte un état périmé : sur un réseau instable, elle
  // remettrait « Actif » sur un compte qu'on vient de désactiver.
  const generation = useRef(0);

  const reload = useCallback(async () => {
    const partie = generation.current;
    dispatch({ type: 'load-start' });
    try {
      const account = await opts.current.client.status();
      if (!vivant.current) return;
      if (partie === generation.current) dispatch({ type: 'load-ok', account });
      else dispatch({ type: 'load-dropped' });
    } catch (e) {
      if (vivant.current) dispatch({ type: 'load-failed', failure: failureOf(e) });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const abonner = opts.current.subscribeNetwork;
    if (!abonner) return undefined;
    // L'abonnement émet l'état courant dès l'inscription : sans ce drapeau,
    // chaque ouverture ferait deux `GET` (le montage, puis ce « retour »).
    let etaitHorsLigne = false;
    return abonner({
      onOffline: () => {
        etaitHorsLigne = true;
        dispatch({ type: 'offline' });
      },
      onOnline: () => {
        dispatch({ type: 'online' });
        // Le vrai retour du réseau recharge : l'état en cache peut dater.
        if (etaitHorsLigne) void reload();
        etaitHorsLigne = false;
      },
    });
  }, [reload]);

  const send = useCallback(
    async (gesture: AccountGesture, call: () => ReturnType<AccountClient['status']>) => {
      if (courant.current.pending !== null) return false;
      generation.current += 1;
      dispatch({ type: 'send', gesture });
      try {
        const account = await call();
        if (vivant.current) dispatch({ type: 'sent', gesture, account });
        return true;
      } catch (e) {
        const failure = failureOf(e);
        if (!vivant.current) return false;
        dispatch({ type: 'send-failed', gesture, failure });
        // Deux refus disent que l'écran a un état périmé : on le relit.
        if (failure.kind === 'nothing-to-cancel' || failure.kind === 'suspended') void reload();
        return false;
      }
    },
    [reload],
  );

  const requestDeletion = useCallback(
    () => send('delete', () => opts.current.client.requestDeletion(courant.current.confirmation)),
    [send],
  );

  const proofDone = useCallback(async (): Promise<void> => {
    // La personne a pu refermer la preuve pendant qu'elle volait. Elle a dit
    // « non » : on ne supprime pas, même si la preuve est passée.
    if (!vivant.current || !courant.current.proofRequested) return;
    dispatch({ type: 'proof-ok' });
    // Le rejeu : même requête, même saisie. La fenêtre de confiance vient
    // de s'ouvrir, le serveur ne redemandera pas de preuve pendant dix minutes.
    await requestDeletion();
  }, [requestDeletion]);

  return {
    state,
    reload,
    deactivate: useCallback(
      () => send('deactivate', () => opts.current.client.deactivate()),
      [send],
    ),
    reactivate: useCallback(
      () => send('reactivate', () => opts.current.client.reactivate()),
      [send],
    ),
    requestDeletion,
    cancelDeletion: useCallback(
      () => send('cancel', () => opts.current.client.cancelDeletion()),
      [send],
    ),
    setConfirmation: useCallback((value: string) => dispatch({ type: 'type', value }), []),
    blurConfirmation: useCallback(() => dispatch({ type: 'blur' }), []),
    proofDone,
    abandonProof: useCallback(() => dispatch({ type: 'proof-abandoned' }), []),
    readNotice: useCallback(() => dispatch({ type: 'notice-read' }), []),
  };
}
