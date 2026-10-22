/**
 * F4.1 — le paiement d'une commande vu de l'écran.
 *
 * Ordre d'exécution :
 *   1. montage → `GET /commandes/:id/paiement` (une tentative existe-t-elle ?) ;
 *   2. « Payer » → `POST` (clé gardée par `useEnvoiUnique`) → la page Papi
 *      s'ouvre dans le navigateur du téléphone (`Linking.openURL`) ;
 *   3. retour au premier plan → relecture ; le serveur relit chez Papi ;
 *   4. tant que l'acheteuse est revenue et que le paiement attend : relecture
 *      toutes les 10 s (la notification de Papi peut arriver un peu après) ;
 *   5. le statut de la commande a changé (payée, annulée) → `surChange`
 *      relit la commande.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import type { payment } from '@jp/contracts';

import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import type { ClientCommande } from '../api.js';

export const RELECTURE_PAIEMENT_MS = 10_000;

export function usePaiement(
  client: ClientCommande,
  orderId: string,
  statutCommande: string | null,
  surChange: () => void,
) {
  const [vue, setVue] = useState<payment.PaymentView | null>(null);
  const [revenu, setRevenu] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);
  const envoyer = useEnvoiUnique();
  const statut = useRef(statutCommande);
  statut.current = statutCommande;
  const vivant = useRef(true);

  const relire = useCallback(async () => {
    try {
      const v = await client.paiement(orderId);
      if (!vivant.current) return;
      setVue(v);
      if (v && statut.current !== null && v.orderStatus !== statut.current) surChange();
    } catch {
      // Hors ligne ou serveur muet : l'état affiché reste, la prochaine relecture dira.
    }
  }, [client, orderId, surChange]);

  useEffect(() => {
    vivant.current = true;
    void relire();
    const abonnement = AppState.addEventListener('change', (e) => {
      if (e === 'active') void relire();
    });
    return () => {
      vivant.current = false;
      abonnement.remove();
    };
  }, [relire]);

  const attend = revenu && (vue?.status === 'awaiting_operator' || vue?.status === 'initiated');
  useEffect(() => {
    if (!attend) return;
    const t = setInterval(() => void relire(), RELECTURE_PAIEMENT_MS);
    return () => clearInterval(t);
  }, [attend, relire]);

  const payer = useCallback(async () => {
    setEnCours(true);
    setErreur(null);
    try {
      const v = await envoyer({ orderId }, (cle) => client.payer(orderId, cle));
      if (!vivant.current) return;
      setVue(v);
      if (v.paymentUrl) {
        setRevenu(true);
        await Linking.openURL(v.paymentUrl);
      } else if (v.orderStatus !== statut.current) {
        surChange();
      }
    } catch (e) {
      if (vivant.current) setErreur(e);
    } finally {
      if (vivant.current) setEnCours(false);
    }
  }, [client, envoyer, orderId, surChange]);

  return { vue, revenu, enCours, erreur, payer };
}

export type UsePaiement = ReturnType<typeof usePaiement>;
