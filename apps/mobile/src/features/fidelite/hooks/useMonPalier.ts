/**
 * V2-11 (F7.19) — mon palier chez une boutique, sur sa vitrine. Sans session
 * ou sans classement (R-R6), rien : la vitrine reste publique.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { loyalty } from '@jp/contracts';
import type { Language } from '@jp/i18n';

import { etatSession } from '../../../noyau/session.js';
import { secret } from '../../../noyau/stockage.js';
import { ClientFidelite } from '../api.js';

export function useMonPalier(o: {
  readonly base: string;
  readonly language: Language;
  readonly ref: string;
}) {
  const jeton = useRef<string | null>(null);
  const client = useMemo(
    () => new ClientFidelite({ base: o.base, language: o.language, token: () => jeton.current }),
    [o.base, o.language],
  );
  const [palier, setPalier] = useState<loyalty.MyTier | null>(null);
  useEffect(() => {
    let vivant = true;
    void etatSession(secret).then(async (s) => {
      if (s.quoi !== 'ouverte') return;
      jeton.current = s.token;
      try {
        const m = await client.monPalier(o.ref);
        // Un code vaut même sans paliers (R-R6 ne concerne que le classement).
        if (vivant) setPalier(m.visible || m.codes.length > 0 ? m : null);
      } catch {
        // Un palier non lu ne casse pas la vitrine.
      }
    });
    return () => {
      vivant = false;
    };
  }, [client, o.ref]);
  return palier;
}
