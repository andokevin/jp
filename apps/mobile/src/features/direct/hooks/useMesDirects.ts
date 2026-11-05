/** V2-4a — « Mes directs » et les directs en cours (accueil). */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { live } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { ClientDirect } from '../api.js';
import { useRelecture } from './useRelecture.js';

export type EtatListeDirects<T> =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'horsLigne' }
  | { readonly etat: 'erreur' }
  | { readonly etat: 'pret'; readonly donnee: T };

export function useMesDirects(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
}) {
  const client = useMemo(
    () => new ClientDirect({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [etat, setEtat] = useState<EtatListeDirects<live.LiveSummaryPage>>({ etat: 'chargement' });
  const recharger = useCallback(() => {
    client.mesDirects().then(
      (donnee) => setEtat({ etat: 'pret', donnee }),
      (e: unknown) => setEtat({ etat: e instanceof Offline ? 'horsLigne' : 'erreur' }),
    );
  }, [client]);
  useEffect(() => recharger(), [recharger]);
  return { client, etat, recharger };
}

/** Les directs vivants, relus toutes les 30 s : un bandeau d'accueil, sans compte. */
export function useDirectsEnCours(o: { readonly base: string; readonly language: Language }) {
  const client = useMemo(
    () => new ClientDirect({ base: o.base, language: o.language, token: () => null }),
    [o.base, o.language],
  );
  const [directs, setDirects] = useState<readonly live.LiveNowList['elements'][number][]>([]);
  const relire = useCallback(() => {
    client.enCours().then(
      (l) => setDirects(l.elements),
      () => undefined,
    );
  }, [client]);
  useEffect(() => relire(), [relire]);
  useRelecture(relire, 30_000);
  return directs;
}
