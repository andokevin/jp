/**
 * F5.11 — le fil de remise : la lecture (relue au premier plan et après
 * chaque geste) et les trois gestes — écrire, proposer, accepter. Chaque
 * envoi porte sa clé (`useEnvoiUnique`) : un double appui n'écrit qu'une fois.
 */
import { useCallback, useState } from 'react';
import type { order } from '@jp/contracts';

import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import { saisiePoint } from '../remise-vue.js';
import { useClientCommande, useLecture, type AccesCommande } from './useCommande.js';

export function useRemise(o: AccesCommande, orderId: string) {
  const client = useClientCommande(o);
  const lecture = useLecture<order.HandoverThread>(
    useCallback(() => client.remise(orderId), [client, orderId]),
  );
  const { relire } = lecture;
  const envoyer = useEnvoiUnique();
  const [brouillon, setBrouillon] = useState('');
  const [formulaire, setFormulaire] = useState(false);
  const [lieu, setLieu] = useState('');
  const [jour, setJour] = useState<number | null>(null);
  const [heure, setHeure] = useState<number | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);

  const executer = useCallback(
    async (contenu: unknown, appel: (cle: string) => Promise<unknown>, apres: () => void) => {
      setEnCours(true);
      setErreur(null);
      try {
        await envoyer(contenu, appel);
        apres();
      } catch (e) {
        setErreur(e);
      } finally {
        setEnCours(false);
        // Réussi ou refusé (la proposition a changé…) : on relit ce qui est.
        relire();
      }
    },
    [envoyer, relire],
  );

  const ecrire = useCallback(() => {
    const text = brouillon.trim();
    if (!text) return Promise.resolve();
    return executer(
      { orderId, text },
      (cle) => client.ecrireRemise(orderId, { text }, cle),
      () => setBrouillon(''),
    );
  }, [brouillon, client, executer, orderId]);

  const proposer = useCallback(() => {
    const saisie = saisiePoint(lieu, jour, heure, new Date());
    if (!saisie) return Promise.resolve();
    return executer(
      { orderId, ...saisie },
      (cle) => client.proposerRemise(orderId, saisie, cle),
      () => {
        setFormulaire(false);
        setLieu('');
        setJour(null);
        setHeure(null);
      },
    );
  }, [client, executer, heure, jour, lieu, orderId]);

  const accepter = useCallback(
    (proposedAt: string) =>
      executer(
        { orderId, proposedAt },
        (cle) => client.accepterRemise(orderId, { proposedAt }, cle),
        () => undefined,
      ),
    [client, executer, orderId],
  );

  return {
    etat: lecture.etat,
    reessayer: lecture.reessayer,
    relire,
    brouillon,
    saisirBrouillon: setBrouillon,
    formulaire,
    ouvrirFormulaire: () => setFormulaire(true),
    fermerFormulaire: () => setFormulaire(false),
    lieu,
    saisirLieu: setLieu,
    jour,
    choisirJour: (d: number) => {
      setJour(d);
      setHeure(null);
    },
    heure,
    choisirHeure: setHeure,
    enCours,
    erreur,
    ecrire,
    proposer,
    accepter,
  };
}

export type UseRemise = ReturnType<typeof useRemise>;
