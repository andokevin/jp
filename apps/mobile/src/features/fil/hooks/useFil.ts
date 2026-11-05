/** V2-5 — le fil, lu à l'ouverture et relu au « tirer pour actualiser ». */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { feed } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { ClientFil } from '../api.js';

export type EtatFil =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'horsLigne' }
  | { readonly etat: 'erreur' }
  | { readonly etat: 'pret'; readonly fil: feed.Feed; readonly enCours: boolean };

export function useFil(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
}) {
  const client = useMemo(
    () => new ClientFil({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [etat, setEtat] = useState<EtatFil>({ etat: 'chargement' });
  const tour = useRef(0);
  const lire = useCallback(() => {
    const moi = (tour.current += 1);
    setEtat((e) => (e.etat === 'pret' ? { ...e, enCours: true } : { etat: 'chargement' }));
    client.lire().then(
      (fil) => {
        if (moi === tour.current) setEtat({ etat: 'pret', fil, enCours: false });
      },
      (e: unknown) => {
        if (moi !== tour.current) return;
        setEtat((avant) =>
          avant.etat === 'pret'
            ? { ...avant, enCours: false }
            : { etat: e instanceof Offline ? 'horsLigne' : 'erreur' },
        );
      },
    );
  }, [client]);
  useEffect(() => lire(), [lire]);
  return { etat, lire };
}
