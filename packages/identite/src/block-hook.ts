/**
 * F0.12 — le hook de l'écran « Personnes bloquées »
 *
 * Même forme que `useProfile` : options lues par une référence (un objet
 * neuf à chaque rendu ne relance rien), garde `vivant` contre une écriture
 * après démontage, rechargement au retour du réseau.
 */
import { useCallback, useEffect, useReducer, useRef } from 'react';

import type { BlockClient } from './block-api.js';
import {
  canLoadMore,
  canUnblock,
  initialBlockListState,
  reduceBlockList,
  type BlockListState,
} from './block-flow.js';
import type { NetworkSubscription } from './hook.js';

export interface BlockListOptions {
  readonly client: Pick<BlockClient, 'list' | 'unblock'>;
  readonly subscribeNetwork?: NetworkSubscription;
}

export interface UseBlockList {
  readonly state: BlockListState;
  readonly reload: () => Promise<void>;
  readonly loadMore: () => Promise<void>;
  readonly unblock: (userId: string) => Promise<void>;
  readonly readNotice: () => void;
}

export function useBlockList(options: BlockListOptions): UseBlockList {
  const [state, dispatch] = useReducer(reduceBlockList, initialBlockListState);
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

  const reload = useCallback(async () => {
    dispatch({ type: 'load-start' });
    try {
      const page = await opts.current.client.list(null);
      if (vivant.current) dispatch({ type: 'load-ok', page });
    } catch {
      if (vivant.current) dispatch({ type: 'load-failed' });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const abonner = opts.current.subscribeNetwork;
    if (!abonner) return undefined;
    let etaitHorsLigne = false;
    return abonner({
      onOffline: () => {
        etaitHorsLigne = true;
        dispatch({ type: 'offline' });
      },
      onOnline: () => {
        dispatch({ type: 'online' });
        if (etaitHorsLigne) void reload();
        etaitHorsLigne = false;
      },
    });
  }, [reload]);

  const loadMore = useCallback(async () => {
    const s = courant.current;
    if (!canLoadMore(s)) return;
    dispatch({ type: 'more-start' });
    try {
      const page = await opts.current.client.list(s.next);
      if (vivant.current) dispatch({ type: 'more-ok', page });
    } catch {
      if (vivant.current) dispatch({ type: 'more-failed' });
    }
  }, []);

  /*
   * Les déblocages en vol, tenus HORS de l'état : `courant.current` n'est mis
   * à jour qu'au rendu suivant, et deux appuis dans la même image passeraient
   * tous les deux — deux `DELETE`, et un premier échec qui ferait revenir une
   * ligne que le second a débloquée (défaut trouvé en revue).
   */
  const enVol = useRef(new Set<string>());

  const unblock = useCallback(async (userId: string) => {
    if (!canUnblock(courant.current) || enVol.current.has(userId)) return;
    enVol.current.add(userId);
    dispatch({ type: 'unblock-start', userId });
    try {
      await opts.current.client.unblock(userId);
      if (vivant.current) dispatch({ type: 'unblock-ok', userId });
    } catch {
      if (vivant.current) dispatch({ type: 'unblock-failed', userId });
    } finally {
      enVol.current.delete(userId);
    }
  }, []);

  return {
    state,
    reload,
    loadMore,
    unblock,
    readNotice: useCallback(() => dispatch({ type: 'read-notice' }), []),
  };
}
