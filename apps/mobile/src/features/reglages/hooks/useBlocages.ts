/**
 * F0.12 — l'adaptateur mobile de `useBlockList` : le client, l'en-tête
 * d'économie de données, l'écoute du réseau. Même forme que `useProfil`.
 */
import { useMemo } from 'react';
import { BlockClient, useBlockList, type NetworkSubscription } from '@jp/identite';
import type { Language } from '@jp/i18n';

import { useEconomie } from '../../../noyau/EconomieContexte.js';
import { ecouterReseau } from '../../../noyau/abonnements.js';

export interface OptionsBlocages {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
  readonly fetch?: typeof fetch;
  readonly subscribeNetwork?: NetworkSubscription;
}

export function useBlocages(options: OptionsBlocages) {
  const dataSaver = useEconomie().actif;
  const client = useMemo(
    () =>
      new BlockClient({
        base: options.base,
        language: options.language,
        token: options.token,
        dataSaver,
        ...(options.fetch ? { fetch: options.fetch } : {}),
      }),
    [options.base, options.language, options.token, options.fetch, dataSaver],
  );
  return useBlockList({ client, subscribeNetwork: options.subscribeNetwork ?? ecouterReseau });
}
