/**
 * V2-3 (F7.1, R-Q1) — l'abonnement à UNE boutique, depuis sa vitrine.
 *
 * La vitrine se lit sans compte : la session est lue ici, à part. Sans
 * session, `connecte` est faux et l'appui ne part pas (l'écran invite à se
 * connecter). Avec : l'appui change l'écran TOUT DE SUITE (`basculer`), la
 * réponse du serveur corrige, un échec rend l'état d'avant.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { follow } from '@jp/contracts';
import type { Language } from '@jp/i18n';

import { etatSession } from '../../../noyau/session.js';
import { secret } from '../../../noyau/stockage.js';
import { ClientAbonnements } from '../api.js';
import { basculer } from '../vue.js';

export function useAbonnement(o: {
  readonly base: string;
  readonly language: Language;
  readonly ref: string;
}) {
  const jeton = useRef<string | null>(null);
  const [connecte, setConnecte] = useState<boolean | null>(null);
  const [etat, setEtat] = useState<follow.FollowState | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [echec, setEchec] = useState(false);
  const client = useMemo(
    () => new ClientAbonnements({ base: o.base, language: o.language, token: () => jeton.current }),
    [o.base, o.language],
  );

  useEffect(() => {
    let vivant = true;
    void etatSession(secret).then(async (s) => {
      if (!vivant) return;
      if (s.quoi !== 'ouverte') {
        setConnecte(false);
        return;
      }
      jeton.current = s.token;
      setConnecte(true);
      try {
        const lu = await client.etat(o.ref);
        if (vivant) setEtat(lu);
      } catch {
        // L'état reste inconnu : le bouton attend, la vitrine s'affiche.
      }
    });
    return () => {
      vivant = false;
    };
  }, [client, o.ref]);

  const appuyer = useCallback(async () => {
    if (!etat || enCours) return;
    const avant = etat;
    setEtat(basculer(avant));
    setEnCours(true);
    setEchec(false);
    try {
      setEtat(await (avant.following ? client.nePlusSuivre(o.ref) : client.suivre(o.ref)));
    } catch {
      setEtat(avant);
      setEchec(true);
    } finally {
      setEnCours(false);
    }
  }, [client, etat, enCours, o.ref]);

  return { connecte, etat, enCours, echec, appuyer };
}

export type UseAbonnement = ReturnType<typeof useAbonnement>;
