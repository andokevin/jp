/**
 * F0.15 — l'adaptateur mobile de `useEmailChange` : le client, l'en-tête
 * d'économie de données. Même forme que `useBlocages`.
 */
import { useMemo } from 'react';
import {
  EmailChangeClient,
  useEmailChange,
  EMAIL_CHANGE_LABELS,
  screenLanguage,
} from '@jp/identite';
import type { Language } from '@jp/i18n';

import { useEconomie } from '../../../noyau/EconomieContexte.js';

export interface OptionsChangementEmail {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
  readonly surChange?: (email: string) => void;
  readonly fetch?: typeof fetch;
}

export function useChangementEmail(options: OptionsChangementEmail) {
  const dataSaver = useEconomie().actif;
  const client = useMemo(
    () =>
      new EmailChangeClient({
        base: options.base,
        language: options.language,
        token: options.token,
        dataSaver,
        ...(options.fetch ? { fetch: options.fetch } : {}),
      }),
    [options.base, options.language, options.token, options.fetch, dataSaver],
  );
  return useEmailChange({
    client,
    offlineMessage: EMAIL_CHANGE_LABELS[screenLanguage(options.language)].offline,
    ...(options.surChange ? { onChanged: options.surChange } : {}),
  });
}
