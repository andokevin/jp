/** V2-7 — « Mes alertes de retour » : la liste, et « Ne plus me prévenir ». */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { restock } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { ClientAlertes } from '../api.js';

export type EtatMesAlertes =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'erreur'; readonly horsLigne: boolean }
  | { readonly etat: 'pret'; readonly elements: readonly restock.RestockAlert[] };

export function useMesAlertes(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
}) {
  const client = useMemo(
    () => new ClientAlertes({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [etat, setEtat] = useState<EtatMesAlertes>({ etat: 'chargement' });
  const lire = useCallback(() => {
    client.lister().then(
      (l) => setEtat({ etat: 'pret', elements: l.elements }),
      (e: unknown) => setEtat({ etat: 'erreur', horsLigne: e instanceof Offline }),
    );
  }, [client]);
  useEffect(() => lire(), [lire]);

  const annuler = useCallback(
    async (a: restock.RestockAlert) => {
      setEtat((e) =>
        e.etat === 'pret'
          ? { etat: 'pret', elements: e.elements.filter((x) => x.variantId !== a.variantId) }
          : e,
      );
      try {
        await client.annuler(a.variantId);
      } catch {
        lire();
      }
    },
    [client, lire],
  );

  return { etat, lire, annuler };
}
