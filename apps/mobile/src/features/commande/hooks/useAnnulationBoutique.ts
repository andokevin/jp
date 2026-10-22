/**
 * F3.9 — la boutique annule une commande reçue : panneau, motif obligatoire,
 * texte pour « Autre », envoi avec sa clé, commande relue (`surFait`).
 */
import { useCallback, useState } from 'react';
import type { order } from '@jp/contracts';

import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import type { ClientCommande } from '../api.js';
import { saisieBoutique } from '../annulation-vue.js';

export function useAnnulationBoutique(
  client: ClientCommande,
  orderId: string,
  surFait: () => void,
) {
  const [ouverte, setOuverte] = useState(false);
  const [motif, setMotif] = useState<order.ShopCancelReason | null>(null);
  const [note, setNote] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);
  const envoyer = useEnvoiUnique();
  const saisie = saisieBoutique(motif, note);

  const confirmer = useCallback(async () => {
    if (!saisie) return;
    setEnCours(true);
    setErreur(null);
    try {
      await envoyer({ orderId, ...saisie }, (cle) => client.annulerBoutique(orderId, saisie, cle));
      setOuverte(false);
      surFait();
    } catch (e) {
      setErreur(e);
    } finally {
      setEnCours(false);
    }
  }, [client, envoyer, orderId, saisie, surFait]);

  return {
    ouverte,
    motif,
    note,
    enCours,
    erreur,
    pret: saisie !== null,
    ouvrir: () => setOuverte(true),
    fermer: () => {
      setOuverte(false);
      setErreur(null);
    },
    choisir: (m: order.ShopCancelReason) => setMotif(m),
    saisirNote: setNote,
    confirmer,
  };
}
