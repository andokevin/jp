/**
 * F0.16 — l'adaptateur mobile de `usePhoneVerification` : le client, l'en-tête
 * d'économie de données. Même forme que `useBlocages`.
 */
import { useMemo } from 'react';
import { PHONE_LABELS, PhoneClient, screenLanguage, usePhoneVerification } from '@jp/identite';
import type { Language } from '@jp/i18n';

import { useEconomie } from '../../../noyau/EconomieContexte.js';

export interface OptionsTelephone {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
  readonly fetch?: typeof fetch;
}

export function useVerificationTelephone(options: OptionsTelephone) {
  const dataSaver = useEconomie().actif;
  const client = useMemo(
    () =>
      new PhoneClient({
        base: options.base,
        language: options.language,
        token: options.token,
        dataSaver,
        ...(options.fetch ? { fetch: options.fetch } : {}),
      }),
    [options.base, options.language, options.token, options.fetch, dataSaver],
  );
  return usePhoneVerification({
    client,
    offlineMessage: PHONE_LABELS[screenLanguage(options.language)].offline,
  });
}
