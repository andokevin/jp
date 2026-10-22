/**
 * F3.8 — annuler une commande depuis « Ma commande » : le panneau de
 * confirmation (ouvert, motif choisi), l'envoi avec sa clé (`useEnvoiUnique`),
 * puis la commande relue (`surFait`).
 */
import { useCallback, useState } from 'react';
import type { order } from '@jp/contracts';

import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import type { ClientCommande } from '../api.js';

export function useAnnulation(client: ClientCommande, orderId: string, surFait: () => void) {
  const [ouverte, setOuverte] = useState(false);
  const [motif, setMotif] = useState<order.BuyerCancelReason | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);
  const envoyer = useEnvoiUnique();

  const confirmer = useCallback(async () => {
    setEnCours(true);
    setErreur(null);
    const saisie = motif ? { reason: motif } : {};
    try {
      await envoyer({ orderId, ...saisie }, (cle) => client.annuler(orderId, saisie, cle));
      setOuverte(false);
      surFait();
    } catch (e) {
      setErreur(e);
    } finally {
      setEnCours(false);
    }
  }, [client, envoyer, motif, orderId, surFait]);

  return {
    ouverte,
    motif,
    enCours,
    erreur,
    ouvrir: () => setOuverte(true),
    fermer: () => {
      setOuverte(false);
      setErreur(null);
    },
    // Un second appui sur le motif choisi le retire : il reste facultatif.
    choisir: (m: order.BuyerCancelReason) => setMotif((x) => (x === m ? null : m)),
    confirmer,
  };
}

export type UseAnnulation = ReturnType<typeof useAnnulation>;
