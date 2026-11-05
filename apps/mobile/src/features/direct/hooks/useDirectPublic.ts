/**
 * V2-4a — l'écran du direct, côté acheteuse : l'état et l'article à l'écran
 * relus toutes les 3 s, le chat relu « après le dernier vu » (une coupure ne
 * fait rien perdre : la relecture suivante rattrape), l'écriture avec un
 * compte. Sans compte, on regarde et on lit ; « Je prends » passe par
 * `useAchatFiche` (l'invitée réserve, comme sur une fiche).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { live } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

import { etatSession } from '../../../noyau/session.js';
import { secret } from '../../../noyau/stockage.js';
import { ClientDirect } from '../api.js';
import { dernierId, fusionnerMessages } from '../vue.js';
import { useRelecture } from './useRelecture.js';

export type EtatDirect =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'erreur' }
  | { readonly etat: 'horsLigne' }
  | { readonly etat: 'pret'; readonly direct: live.LivePublic; readonly horsLigne: boolean };

export function useDirectPublic(o: {
  readonly base: string;
  readonly language: Language;
  readonly id: string;
}) {
  const jeton = useRef<string | null>(null);
  const [connecte, setConnecte] = useState(false);
  const client = useMemo(
    () => new ClientDirect({ base: o.base, language: o.language, token: () => jeton.current }),
    [o.base, o.language],
  );
  const [etat, setEtat] = useState<EtatDirect>({ etat: 'chargement' });
  const [messages, setMessages] = useState<readonly live.LiveMessage[]>([]);
  const [envoi, setEnvoi] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);
  const dernier = useRef<string | undefined>(undefined);

  const relire = useCallback(() => {
    client.public(o.id).then(
      (direct) => setEtat({ etat: 'pret', direct, horsLigne: false }),
      (e: unknown) =>
        setEtat((avant) =>
          avant.etat === 'pret'
            ? { ...avant, horsLigne: e instanceof Offline }
            : { etat: e instanceof Offline ? 'horsLigne' : 'erreur' },
        ),
    );
    client.messages(o.id, dernier.current).then(
      (m) =>
        setMessages((avant) => {
          const apres = fusionnerMessages(avant, m.elements);
          dernier.current = dernierId(apres);
          return apres;
        }),
      () => undefined,
    );
  }, [client, o.id]);

  useEffect(() => {
    let vivant = true;
    void etatSession(secret).then((s) => {
      if (!vivant) return;
      if (s.quoi === 'ouverte') {
        jeton.current = s.token;
        setConnecte(true);
      }
      relire();
    });
    return () => {
      vivant = false;
    };
  }, [relire]);

  const vivant = etat.etat !== 'pret' || etat.direct.status !== 'ended';
  useRelecture(relire, live.LIVE_RELECTURE_S * 1000, vivant);

  /** F2.10 — écrire. Rend `true` si le message est parti (le champ se vide). */
  const ecrire = useCallback(
    async (texte: string) => {
      if (!connecte || envoi) return false;
      setEnvoi(true);
      setRefus(null);
      try {
        const m = await client.ecrire(o.id, texte);
        setMessages((avant) => {
          const apres = fusionnerMessages(avant, [m]);
          dernier.current = dernierId(apres);
          return apres;
        });
        return true;
      } catch (e) {
        if (e instanceof ApiRequestFailed && e.body?.champs?.['text'] === 'coordonnees') {
          setRefus('coordonnees');
        } else {
          setRefus(e instanceof ApiRequestFailed && e.body?.message ? e.body.message : 'erreur');
        }
        return false;
      } finally {
        setEnvoi(false);
      }
    },
    [client, connecte, envoi, o.id],
  );

  return { etat, messages, connecte, ecrire, envoi, refus, relire };
}

export type UseDirectPublic = ReturnType<typeof useDirectPublic>;
