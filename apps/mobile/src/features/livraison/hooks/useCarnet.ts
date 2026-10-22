/**
 * F3.3 — le carnet d'adresses côté écran : la lecture (quatre états) et les
 * trois écritures. Après chaque écriture réussie, le carnet est relu : le
 * compteur « n sur 10 » vient toujours du serveur.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { address } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { Offline } from '@jp/identite';

import { useEconomie } from '../../../noyau/EconomieContexte.js';
import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import { ClientLivraison } from '../api.js';

export type EtatCarnet =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'pret'; readonly carnet: address.AddressBook }
  | { readonly etat: 'erreur' }
  | { readonly etat: 'horsLigne' };

export interface OptionsCarnet {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
}

export function useCarnet(o: OptionsCarnet) {
  const dataSaver = useEconomie().actif;
  const client = useMemo(
    () => new ClientLivraison({ base: o.base, language: o.language, token: o.token, dataSaver }),
    [o.base, o.language, o.token, dataSaver],
  );
  const [etat, setEtat] = useState<EtatCarnet>({ etat: 'chargement' });
  // Seule la dernière lecture écrit : une réponse lente d'avant un
  // « Réessayer » n'écrase pas la plus récente (même garde que `useCharge`).
  const tour = useRef(0);
  const recharger = useCallback(() => {
    const moi = (tour.current += 1);
    client.lister().then(
      (carnet) => moi === tour.current && setEtat({ etat: 'pret', carnet }),
      (e: unknown) =>
        moi === tour.current && setEtat({ etat: e instanceof Offline ? 'horsLigne' : 'erreur' }),
    );
  }, [client]);
  const reessayer = useCallback(() => {
    setEtat({ etat: 'chargement' });
    recharger();
  }, [recharger]);
  useEffect(() => {
    recharger();
    // Revue — démonté, plus aucune lecture en vol n'écrit.
    return () => {
      tour.current += 1;
    };
  }, [recharger]);

  // Revue — une instance par opération : un ajout coupé hors ligne garde sa
  // clé même si une modification part entre-temps.
  const envoyerAjout = useEnvoiUnique();
  const envoyerModif = useEnvoiUnique();

  /**
   * Revue — la réponse du serveur est posée tout de suite (l'ajout en tête,
   * la modification à sa place), puis le carnet est relu : pas de retour sur
   * l'ancienne liste le temps d'un aller-retour.
   */
  const poser = useCallback((a: address.Address, enTete: boolean) => {
    setEtat((e) => {
      if (e.etat !== 'pret') return e;
      const autres = e.carnet.items.filter((x) => x.id !== a.id);
      const items = enTete ? [a, ...autres] : e.carnet.items.map((x) => (x.id === a.id ? a : x));
      return { etat: 'pret', carnet: { ...e.carnet, items } };
    });
  }, []);

  /** `null` : un envoi était déjà en vol (double appui). Lève l'erreur de l'appel. */
  const ajouter = useCallback(
    async (saisie: address.AddressInput) => {
      const r = await envoyerAjout(saisie, (cle) => client.ajouter(saisie, cle));
      if (r) {
        poser(r, true);
        recharger();
      }
      return r;
    },
    [client, envoyerAjout, poser, recharger],
  );

  const modifier = useCallback(
    async (id: string, patch: address.AddressPatch) => {
      const r = await envoyerModif({ id, patch }, (cle) => client.modifier(id, patch, cle));
      if (r) {
        poser(r, false);
        recharger();
      }
      return r;
    },
    [client, envoyerModif, poser, recharger],
  );

  const supprimer = useCallback(
    async (id: string) => {
      await client.supprimer(id);
      recharger();
    },
    [client, recharger],
  );

  return { etat, reessayer, recharger, ajouter, modifier, supprimer };
}

export type UseCarnet = ReturnType<typeof useCarnet>;
