/**
 * F5.2 — les gestes de livraison depuis une commande : la boutique déclare
 * l'étape suivante (et le moyen à l'expédition), l'acheteuse confirme la
 * réception. Chaque envoi porte sa clé (`useEnvoiUnique`) ; la commande est
 * relue ensuite (`surFait`).
 */
import { useCallback, useState } from 'react';
import type { order } from '@jp/contracts';

import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import type { ClientCommande } from '../api.js';

export function useLivraison(client: ClientCommande, orderId: string, surFait: () => void) {
  const [moyen, setMoyen] = useState<order.ShippingMethod | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);
  const envoyer = useEnvoiUnique();

  const executer = useCallback(
    async (contenu: unknown, appel: (cle: string) => Promise<order.Order>) => {
      setEnCours(true);
      setErreur(null);
      try {
        await envoyer(contenu, appel);
        setMoyen(null);
        surFait();
      } catch (e) {
        setErreur(e);
      } finally {
        setEnCours(false);
      }
    },
    [envoyer, surFait],
  );

  const avancer = useCallback(
    (statut: 'preparing' | 'shipped' | 'delivered') => {
      const saisie: order.ShopOrderAdvance =
        statut === 'shipped' && moyen ? { status: statut, method: moyen } : { status: statut };
      return executer({ orderId, ...saisie }, (cle) => client.avancer(orderId, saisie, cle));
    },
    [client, executer, moyen, orderId],
  );

  const confirmer = useCallback(
    () => executer({ orderId, recue: true }, (cle) => client.recue(orderId, cle)),
    [client, executer, orderId],
  );

  return {
    moyen,
    // Un second appui sur le moyen choisi le retire : il reste facultatif.
    choisirMoyen: (m: order.ShippingMethod) => setMoyen((x) => (x === m ? null : m)),
    enCours,
    erreur,
    avancer,
    confirmer,
  };
}
