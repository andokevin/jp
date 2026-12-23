/** V2-10 — « Mes promotions » : la liste, et « Arrêter ». */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { promotion } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { ClientPromotions } from '../api.js';

export type EtatPromotions =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'erreur'; readonly horsLigne: boolean }
  | { readonly etat: 'pret'; readonly elements: readonly promotion.Promotion[] };

export function usePromotions(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
}) {
  const client = useMemo(
    () => new ClientPromotions({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [etat, setEtat] = useState<EtatPromotions>({ etat: 'chargement' });
  const lire = useCallback(() => {
    client.lister().then(
      (l) => setEtat({ etat: 'pret', elements: l.elements }),
      (e: unknown) => setEtat({ etat: 'erreur', horsLigne: e instanceof Offline }),
    );
  }, [client]);
  useEffect(() => lire(), [lire]);

  const arreter = useCallback(
    async (id: string) => {
      try {
        const p = await client.arreter(id);
        setEtat((e) =>
          e.etat === 'pret'
            ? { etat: 'pret', elements: e.elements.map((x) => (x.id === id ? p : x)) }
            : e,
        );
      } catch {
        lire();
      }
    },
    [client, lire],
  );

  return { etat, lire, arreter };
}

export type UsePromotions = ReturnType<typeof usePromotions>;
