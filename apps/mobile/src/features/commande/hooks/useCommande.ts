/**
 * F3.7 — une commande, ou la liste des miennes, en quatre états. Relue au
 * retour au premier plan : le statut avance sans l'acheteuse (paiement F4.1,
 * expédition).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { order } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { useEconomie } from '../../../noyau/EconomieContexte.js';
import { ClientCommande } from '../api.js';

export type Lecture<T> =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'pret'; readonly donnee: T }
  | { readonly etat: 'erreur' }
  | { readonly etat: 'horsLigne' };

export interface AccesCommande {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
}

export function useClientCommande(o: AccesCommande): ClientCommande {
  const dataSaver = useEconomie().actif;
  return useMemo(
    () => new ClientCommande({ base: o.base, language: o.language, token: o.token, dataSaver }),
    [o.base, o.language, o.token, dataSaver],
  );
}

export function useLecture<T>(lire: () => Promise<T>) {
  const [etat, setEtat] = useState<Lecture<T>>({ etat: 'chargement' });
  const tour = useRef(0);
  const relire = useCallback(() => {
    const moi = (tour.current += 1);
    setEtat((e) => (e.etat === 'pret' ? e : { etat: 'chargement' }));
    lire().then(
      (donnee) => moi === tour.current && setEtat({ etat: 'pret', donnee }),
      (e: unknown) =>
        moi === tour.current && setEtat({ etat: e instanceof Offline ? 'horsLigne' : 'erreur' }),
    );
  }, [lire]);
  useEffect(() => {
    relire();
    return () => {
      tour.current += 1;
    };
  }, [relire]);
  useEffect(() => {
    const abonnement = AppState.addEventListener('change', (e) => {
      if (e === 'active') relire();
    });
    return () => abonnement.remove();
  }, [relire]);
  const reessayer = useCallback(() => {
    setEtat({ etat: 'chargement' });
    relire();
  }, [relire]);
  return { etat, reessayer, relire };
}

export function useCommande(o: AccesCommande, id: string) {
  const client = useClientCommande(o);
  return useLecture<order.Order>(useCallback(() => client.lire(id), [client, id]));
}

export function useCommandes(o: AccesCommande) {
  const client = useClientCommande(o);
  return useLecture<order.OrderList>(useCallback(() => client.lister(), [client]));
}

export type UseCommande = ReturnType<typeof useCommande>;
export type UseCommandes = ReturnType<typeof useCommandes>;

/** F3.9 — les commandes reçues par la boutique de la session. */
export function useCommandesBoutique(o: AccesCommande) {
  const client = useClientCommande(o);
  return useLecture<order.ShopOrderList>(useCallback(() => client.listerBoutique(), [client]));
}

/** F3.9 — une commande reçue. */
export function useCommandeBoutique(o: AccesCommande, id: string) {
  const client = useClientCommande(o);
  return useLecture<order.Order>(useCallback(() => client.lireBoutique(id), [client, id]));
}

export type UseCommandesBoutique = ReturnType<typeof useCommandesBoutique>;

/** F5.1 — le bordereau d'une commande reçue. */
export function useBordereau(o: AccesCommande, id: string) {
  const client = useClientCommande(o);
  return useLecture<order.PackingSlip>(useCallback(() => client.bordereau(id), [client, id]));
}

export type UseBordereau = ReturnType<typeof useBordereau>;
