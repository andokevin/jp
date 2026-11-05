/**
 * V2-6 — les questions sous une fiche : lues sans compte ; posées avec un
 * compte (la session est lue à part, la fiche est publique). Le filtre du
 * contrat refuse AVANT l'envoi ; le serveur refait le même contrôle.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { question } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

import { etatSession } from '../../../noyau/session.js';
import { secret } from '../../../noyau/stockage.js';
import { ClientQuestions } from '../api.js';
import { ajouterPosee } from '../vue.js';

export type EtatQuestions =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'erreur'; readonly horsLigne: boolean }
  | { readonly etat: 'pret'; readonly page: question.QuestionPage };

export function useQuestionsFiche(o: {
  readonly base: string;
  readonly language: Language;
  readonly articleId: string;
}) {
  const jeton = useRef<string | null>(null);
  const [connecte, setConnecte] = useState(false);
  const client = useMemo(
    () => new ClientQuestions({ base: o.base, language: o.language, token: () => jeton.current }),
    [o.base, o.language],
  );
  const [etat, setEtat] = useState<EtatQuestions>({ etat: 'chargement' });
  const [envoi, setEnvoi] = useState(false);
  /** Le motif d'un refus du serveur (`coordonnees`, `sortie`) ou son message. */
  const [refus, setRefus] = useState<string | null>(null);

  const lire = useCallback(() => {
    client.lister(o.articleId).then(
      (page) => setEtat({ etat: 'pret', page }),
      (e: unknown) => setEtat({ etat: 'erreur', horsLigne: e instanceof Offline }),
    );
  }, [client, o.articleId]);

  useEffect(() => {
    let vivant = true;
    void etatSession(secret).then((s) => {
      if (!vivant) return;
      if (s.quoi === 'ouverte') {
        jeton.current = s.token;
        setConnecte(true);
      }
      lire();
    });
    return () => {
      vivant = false;
    };
  }, [lire]);

  const suite = useCallback(async () => {
    if (etat.etat !== 'pret' || !etat.page.curseurSuivant) return;
    try {
      const p = await client.lister(o.articleId, etat.page.curseurSuivant);
      setEtat({ etat: 'pret', page: { ...p, elements: [...etat.page.elements, ...p.elements] } });
    } catch {
      // La page lue reste ; « Voir plus » se retouche.
    }
  }, [client, etat, o.articleId]);

  /** Rend `true` si la question est partie (le champ se vide). */
  const poser = useCallback(
    async (texte: string) => {
      if (!connecte || envoi) return false;
      setEnvoi(true);
      setRefus(null);
      try {
        const q = await client.poser(o.articleId, texte);
        setEtat((e) => (e.etat === 'pret' ? { etat: 'pret', page: ajouterPosee(e.page, q) } : e));
        return true;
      } catch (e) {
        const champ = e instanceof ApiRequestFailed ? e.body?.champs?.['text'] : undefined;
        setRefus(
          champ === 'coordonnees' || champ === 'sortie'
            ? champ
            : e instanceof ApiRequestFailed && e.body?.message
              ? e.body.message
              : 'erreur',
        );
        return false;
      } finally {
        setEnvoi(false);
      }
    },
    [client, connecte, envoi, o.articleId],
  );

  return { etat, connecte, envoi, refus, lire, suite, poser };
}

export type UseQuestionsFiche = ReturnType<typeof useQuestionsFiche>;
