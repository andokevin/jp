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
 *
 * Lot P — « Payer avec MVola » (C4M) : `payer({ provider: 'c4m', phone })`.
 * Pas de page à ouvrir : la demande arrive sur le téléphone. L'écran attend
 * aussitôt, et relit toutes les 4 s (la confirmation se fait en quelques
 * secondes, sans quitter l'application).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import type { payment } from '@jp/contracts';

import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import type { ClientCommande } from '../api.js';

export const RELECTURE_PAIEMENT_MS = 10_000;
/** Lot P — l'acheteuse reste dans l'application pendant qu'elle confirme : relire plus souvent. */
export const RELECTURE_MVOLA_MS = 4_000;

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
  // Lot P — Papi seul tant que le serveur n'a pas répondu (ou s'il est plus ancien).
  const [moyens, setMoyens] = useState<payment.PaymentOptions>({ papi: true, c4mMvola: false });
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
    void client.moyens().then(
      (m) => vivant.current && setMoyens(m),
      () => undefined,
    );
  }, [client]);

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

  const vivante = vue?.status === 'awaiting_operator' || vue?.status === 'initiated';
  const mvola = vue?.nextAction === 'confirm_on_phone';
  const attend = vivante && (revenu || mvola);
  useEffect(() => {
    if (!attend) return;
    const t = setInterval(() => void relire(), mvola ? RELECTURE_MVOLA_MS : RELECTURE_PAIEMENT_MS);
    return () => clearInterval(t);
  }, [attend, mvola, relire]);

  /** Sans choix : Papi (la page s'ouvre). `true` : la demande est partie. */
  const payer = useCallback(
    async (choix?: payment.PaymentStart): Promise<boolean> => {
      setEnCours(true);
      setErreur(null);
      try {
        const v = await envoyer({ orderId, choix: choix ?? null }, (cle) =>
          client.payer(orderId, cle, choix),
        );
        if (!vivant.current) return true;
        setVue(v);
        if (v.nextAction === 'confirm_on_phone') {
          setRevenu(true);
        } else if (v.paymentUrl) {
          setRevenu(true);
          await Linking.openURL(v.paymentUrl);
        } else if (v.orderStatus !== statut.current) {
          surChange();
        }
        return true;
      } catch (e) {
        if (vivant.current) setErreur(e);
        return false;
      } finally {
        if (vivant.current) setEnCours(false);
      }
    },
    [client, envoyer, orderId, surChange],
  );

  return { vue, revenu, enCours, erreur, payer, moyens };
}

export type UsePaiement = ReturnType<typeof usePaiement>;
