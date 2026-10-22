/**
 * F3.5 — la grille de la vendeuse côté écran : lecture en quatre états,
 * enregistrement avec la même clé tant que le corps ne change pas.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { shipping } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { useEconomie } from '../../../noyau/EconomieContexte.js';
import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import { ClientLivraison } from '../api.js';

export type EtatTarifs =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'pret'; readonly grille: shipping.DeliveryRates }
  | { readonly etat: 'erreur' }
  | { readonly etat: 'horsLigne' };

export function useTarifs(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
}) {
  const dataSaver = useEconomie().actif;
  const client = useMemo(
    () => new ClientLivraison({ base: o.base, language: o.language, token: o.token, dataSaver }),
    [o.base, o.language, o.token, dataSaver],
  );
  const [etat, setEtat] = useState<EtatTarifs>({ etat: 'chargement' });
  const tour = useRef(0);
  const lire = useCallback(() => {
    const moi = (tour.current += 1);
    // Revue — une grille déjà affichée reste à l'écran pendant la relecture
    // (langue, économie de données) : la saisie en cours n'est pas démontée.
    setEtat((e) => (e.etat === 'pret' ? e : { etat: 'chargement' }));
    client.tarifs().then(
      (grille) => moi === tour.current && setEtat({ etat: 'pret', grille }),
      (e: unknown) =>
        moi === tour.current && setEtat({ etat: e instanceof Offline ? 'horsLigne' : 'erreur' }),
    );
  }, [client]);
  useEffect(() => {
    lire();
    return () => {
      tour.current += 1;
    };
  }, [lire]);

  const envoyer = useEnvoiUnique();
  /** `null` : un envoi déjà en vol. La grille renvoyée remplace l'affichée. */
  const enregistrer = useCallback(
    async (grille: shipping.DeliveryRatesPut) => {
      const r = await envoyer(grille, (cle) => client.fixerTarifs(grille, cle));
      if (r) {
        tour.current += 1;
        setEtat({ etat: 'pret', grille: r });
      }
      return r;
    },
    [client, envoyer],
  );

  return { etat, reessayer: lire, enregistrer };
}

export type UseTarifs = ReturnType<typeof useTarifs>;
