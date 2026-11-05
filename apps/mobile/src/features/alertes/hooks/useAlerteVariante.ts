/**
 * V2-7 (F7.4) — l'alerte sur une taille épuisée, depuis la fiche. La fiche se
 * lit sans compte : la session est lue à part ; sans elle, la feuille invite
 * à se connecter.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { restock, storefront } from '@jp/contracts';
import type { Language } from '@jp/i18n';

import { etatSession } from '../../../noyau/session.js';
import { secret } from '../../../noyau/stockage.js';
import { ClientAlertes } from '../api.js';

export function useAlerteVariante(o: { readonly base: string; readonly language: Language }) {
  const jeton = useRef<string | null>(null);
  const [connecte, setConnecte] = useState(false);
  const client = useMemo(
    () => new ClientAlertes({ base: o.base, language: o.language, token: () => jeton.current }),
    [o.base, o.language],
  );
  const [variante, setVariante] = useState<storefront.PublicVariant | null>(null);
  const [etat, setEtat] = useState<restock.RestockAlertState | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [echec, setEchec] = useState(false);

  useEffect(() => {
    let vivant = true;
    void etatSession(secret).then((s) => {
      if (vivant && s.quoi === 'ouverte') {
        jeton.current = s.token;
        setConnecte(true);
      }
    });
    return () => {
      vivant = false;
    };
  }, []);

  const ouvrir = useCallback(
    (v: storefront.PublicVariant) => {
      setVariante(v);
      setEtat(null);
      setEchec(false);
      if (!jeton.current) return;
      client
        .etat(v.id)
        .then(setEtat, () => setEtat({ active: false, position: null, notified: false }));
    },
    [client],
  );

  const agir = useCallback(
    async (f: (id: string) => Promise<restock.RestockAlertState>) => {
      if (!variante) return;
      setEnCours(true);
      setEchec(false);
      try {
        setEtat(await f(variante.id));
      } catch {
        setEchec(true);
      } finally {
        setEnCours(false);
      }
    },
    [variante],
  );

  return {
    connecte,
    variante,
    etat,
    enCours,
    echec,
    ouvrir,
    fermer: () => setVariante(null),
    demander: () => agir((id) => client.demander(id)),
    annuler: () => agir((id) => client.annuler(id)),
  };
}

export type UseAlerteVariante = ReturnType<typeof useAlerteVariante>;
