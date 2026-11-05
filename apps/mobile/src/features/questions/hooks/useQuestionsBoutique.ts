/** V2-6 — « Questions des clientes », côté boutique : à répondre ou toutes ; répondre, masquer. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { question } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

import { ClientQuestions } from '../api.js';

export type EtatQuestionsBoutique =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'erreur'; readonly horsLigne: boolean }
  | { readonly etat: 'pret'; readonly page: question.QuestionOwnPage };

export function useQuestionsBoutique(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
}) {
  const client = useMemo(
    () => new ClientQuestions({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [filtre, setFiltre] = useState<question.QuestionFilter>('sans_reponse');
  const [etat, setEtat] = useState<EtatQuestionsBoutique>({ etat: 'chargement' });
  const [erreur, setErreur] = useState<string | null>(null);
  const tour = useRef(0);

  const lire = useCallback(() => {
    const moi = (tour.current += 1);
    setEtat({ etat: 'chargement' });
    client.boutique(filtre).then(
      (page) => {
        if (moi === tour.current) setEtat({ etat: 'pret', page });
      },
      (e: unknown) => {
        if (moi === tour.current) setEtat({ etat: 'erreur', horsLigne: e instanceof Offline });
      },
    );
  }, [client, filtre]);

  useEffect(() => lire(), [lire]);

  const remplacer = (q: question.QuestionOwn, retirerSiRepondue: boolean) =>
    setEtat((e) => {
      if (e.etat !== 'pret') return e;
      const avant = e.page.elements.find((x) => x.id === q.id);
      const nouvellementRepondue = avant?.reply === null && q.reply !== null;
      const elements =
        retirerSiRepondue && filtre === 'sans_reponse' && (q.reply !== null || q.hidden)
          ? e.page.elements.filter((x) => x.id !== q.id)
          : e.page.elements.map((x) => (x.id === q.id ? q : x));
      return {
        etat: 'pret',
        page: {
          ...e.page,
          elements,
          unanswered: Math.max(0, e.page.unanswered - (nouvellementRepondue ? 1 : 0)),
        },
      };
    });

  const repondre = useCallback(
    async (q: question.QuestionOwn, texte: string) => {
      setErreur(null);
      try {
        remplacer(await client.repondre(q.id, texte), true);
        return true;
      } catch (e) {
        const champ = e instanceof ApiRequestFailed ? e.body?.champs?.['text'] : undefined;
        setErreur(champ === 'coordonnees' || champ === 'sortie' ? champ : 'erreur');
        return false;
      }
    },
    // `remplacer` ne lit que `filtre`, déjà dans les dépendances.
    [client, filtre],
  );

  const moderer = useCallback(
    async (q: question.QuestionOwn) => {
      try {
        remplacer(await client.moderer(q.id, !q.hidden), true);
      } catch {
        setErreur('erreur');
      }
    },
    [client, filtre],
  );

  return { etat, filtre, choisir: setFiltre, lire, repondre, moderer, erreur };
}

export type UseQuestionsBoutique = ReturnType<typeof useQuestionsBoutique>;
