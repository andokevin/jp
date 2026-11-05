/** V2-3 (F7.15) — « Mes abonnées », côté boutique : le compteur, 30 jours, la liste. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { follow } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { ClientAbonnements } from '../api.js';

export type EtatAbonnees =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'horsLigne' }
  | { readonly etat: 'erreur' }
  | { readonly etat: 'pret'; readonly donnees: follow.Followers };

export function useMesAbonnees(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
}) {
  const client = useMemo(
    () => new ClientAbonnements({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [etat, setEtat] = useState<EtatAbonnees>({ etat: 'chargement' });
  const tour = useRef(0);

  const recharger = useCallback(() => {
    const moi = (tour.current += 1);
    setEtat({ etat: 'chargement' });
    client.abonnes().then(
      (d) => {
        if (moi === tour.current) setEtat({ etat: 'pret', donnees: d });
      },
      (e: unknown) => {
        if (moi === tour.current) setEtat({ etat: e instanceof Offline ? 'horsLigne' : 'erreur' });
      },
    );
  }, [client]);

  useEffect(() => recharger(), [recharger]);

  const suite = useCallback(async () => {
    if (etat.etat !== 'pret' || !etat.donnees.curseurSuivant) return;
    try {
      const p = await client.abonnes(etat.donnees.curseurSuivant);
      setEtat({
        etat: 'pret',
        donnees: { ...p, elements: [...etat.donnees.elements, ...p.elements] },
      });
    } catch {
      // La page lue reste.
    }
  }, [client, etat]);

  return { etat, recharger, suite };
}
