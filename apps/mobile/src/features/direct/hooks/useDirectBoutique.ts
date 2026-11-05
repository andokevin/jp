/**
 * V2-4a — le panneau du direct, côté boutique (F2.14) : le direct relu toutes
 * les 3 s pendant qu'il vit (disponibles, réservations), le chat avec les
 * messages masqués, et les actions — démarrer, pause, terminer, montrer un
 * article, masquer un message.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { live } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

import { ClientDirect } from '../api.js';
import { dernierId, fusionnerMessages } from '../vue.js';
import { useRelecture } from './useRelecture.js';

export type EtatPanneau =
  | { readonly etat: 'chargement' }
  | { readonly etat: 'erreur' }
  | { readonly etat: 'horsLigne' }
  | { readonly etat: 'pret'; readonly direct: live.LiveOwn };

export function useDirectBoutique(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
  readonly id: string;
}) {
  const client = useMemo(
    () => new ClientDirect({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [etat, setEtat] = useState<EtatPanneau>({ etat: 'chargement' });
  const [messages, setMessages] = useState<readonly live.LiveMessage[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const dernier = useRef<string | undefined>(undefined);

  const relire = useCallback(() => {
    client.lire(o.id).then(
      (direct) => setEtat({ etat: 'pret', direct }),
      (e: unknown) =>
        setEtat((avant) =>
          avant.etat === 'pret' ? avant : { etat: e instanceof Offline ? 'horsLigne' : 'erreur' },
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

  useEffect(() => relire(), [relire]);
  const vivant =
    etat.etat === 'pret' && (etat.direct.status === 'ongoing' || etat.direct.status === 'paused');
  useRelecture(relire, live.LIVE_RELECTURE_S * 1000, vivant);

  /** Une action : l'écran attend la fiche rendue, l'erreur du serveur s'affiche telle quelle. */
  const agir = useCallback(async (f: () => Promise<live.LiveOwn>) => {
    setEnCours(true);
    setErreur(null);
    try {
      setEtat({ etat: 'pret', direct: await f() });
    } catch (e) {
      setErreur(e instanceof ApiRequestFailed && e.body?.message ? e.body.message : 'erreur');
    } finally {
      setEnCours(false);
    }
  }, []);

  const moderer = useCallback(
    async (m: live.LiveMessage) => {
      try {
        await client.moderer(o.id, m.id, !m.hidden);
        setMessages((avant) => avant.map((x) => (x.id === m.id ? { ...x, hidden: !m.hidden } : x)));
      } catch {
        // Le message reste comme il était ; la relecture suivante dira l'état réel.
      }
    },
    [client, o.id],
  );

  return {
    etat,
    messages,
    enCours,
    erreur,
    relire,
    demarrer: () => agir(() => client.demarrer(o.id)),
    pause: () => agir(() => client.pause(o.id)),
    arreter: () => agir(() => client.arreter(o.id)),
    montrer: (articleId: string | null) => agir(() => client.aLecran(o.id, articleId)),
    moderer,
    ecrire: (texte: string) => client.ecrire(o.id, texte).then(() => relire()),
  };
}

export type UseDirectBoutique = ReturnType<typeof useDirectBoutique>;
