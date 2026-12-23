/** V2-11 (F7.5) — « Mes clientes » : la liste, son tri, ses filtres, la page suivante. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { loyalty } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { ClientFidelite } from '../api.js';

export type EtatClientes =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'erreur'; readonly horsLigne: boolean }
  | { readonly etat: 'pret'; readonly liste: loyalty.CustomerList };

export interface Filtres {
  readonly tri: loyalty.CustomerSort;
  readonly palier: string | null;
  readonly inactives: boolean;
}

export function useClientes(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
  readonly inactivesJours: number;
}) {
  const client = useMemo(
    () => new ClientFidelite({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [filtres, setFiltres] = useState<Filtres>({ tri: 'rang', palier: null, inactives: false });
  const [etat, setEtat] = useState<EtatClientes>({ etat: 'chargement' });
  const tour = useRef(0);

  const requete = useCallback(
    (curseur?: string): Partial<loyalty.CustomerListQuery> => ({
      tri: filtres.tri,
      ...(filtres.palier ? { palier: filtres.palier } : {}),
      ...(filtres.inactives ? { inactivesJours: o.inactivesJours } : {}),
      ...(curseur ? { curseur } : {}),
    }),
    [filtres, o.inactivesJours],
  );

  const lire = useCallback(() => {
    const moi = (tour.current += 1);
    setEtat({ etat: 'chargement' });
    client.clientes(requete()).then(
      (liste) => moi === tour.current && setEtat({ etat: 'pret', liste }),
      (e: unknown) =>
        moi === tour.current && setEtat({ etat: 'erreur', horsLigne: e instanceof Offline }),
    );
  }, [client, requete]);
  useEffect(() => lire(), [lire]);

  const suite = useCallback(() => {
    if (etat.etat !== 'pret' || !etat.liste.curseurSuivant) return;
    const moi = tour.current;
    client.clientes(requete(etat.liste.curseurSuivant)).then(
      (p) =>
        moi === tour.current &&
        setEtat((e) =>
          e.etat === 'pret'
            ? { etat: 'pret', liste: { ...p, elements: [...e.liste.elements, ...p.elements] } }
            : e,
        ),
      () => undefined,
    );
  }, [client, etat, requete]);

  return {
    etat,
    filtres,
    filtrer: (f: Partial<Filtres>) => setFiltres((x) => ({ ...x, ...f })),
    lire,
    suite,
  };
}

export type UseClientes = ReturnType<typeof useClientes>;
