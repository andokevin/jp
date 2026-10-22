/** F6.1 — laisser un avis sur une commande reçue : note, taille, commentaire. */
import { useCallback, useMemo, useState } from 'react';
import type { dispute } from '@jp/contracts';
import type { Language } from '@jp/i18n';

import { useEnvoiUnique } from '../../../noyau/useEnvoiUnique.js';
import { ClientLitige } from '../api.js';
import { saisieAvis } from '../vue.js';

export function useAvis(
  o: { readonly base: string; readonly language: Language; readonly token: () => string | null },
  orderId: string,
) {
  const client = useMemo(
    () => new ClientLitige({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [note, setNote] = useState<number | null>(null);
  const [taille, setTaille] = useState<dispute.SizeFit | null>(null);
  const [texte, setTexte] = useState('');
  const [publie, setPublie] = useState<dispute.MyReview | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<unknown>(null);
  const envoyer = useEnvoiUnique();

  const publier = useCallback(async () => {
    const saisie = saisieAvis(note, taille, texte);
    if (!saisie) return;
    setEnCours(true);
    setErreur(null);
    try {
      setPublie(await envoyer({ orderId, ...saisie }, (cle) => client.noter(orderId, saisie, cle)));
    } catch (e) {
      setErreur(e);
    } finally {
      setEnCours(false);
    }
  }, [client, envoyer, note, orderId, taille, texte]);

  return {
    note,
    choisirNote: setNote,
    taille,
    // Un second appui sur la taille choisie la retire : elle reste facultative.
    choisirTaille: (t: dispute.SizeFit) => setTaille((x) => (x === t ? null : t)),
    texte,
    saisirTexte: setTexte,
    pret: saisieAvis(note, taille, texte) !== null,
    publie,
    enCours,
    erreur,
    publier,
  };
}

export type UseAvis = ReturnType<typeof useAvis>;
