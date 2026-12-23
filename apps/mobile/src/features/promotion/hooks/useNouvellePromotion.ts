/**
 * V2-10 — « Nouvelle promotion » : le formulaire, l'aperçu du net (R-U10)
 * relu 400 ms après la dernière frappe, et « Lancer » protégé par une clé
 * d'idempotence gardée tant que la saisie ne change pas.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { promotion } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

import { ClientPromotions } from '../api.js';
import type { LibellesPromotion } from '../libelles.js';
import { FORMULAIRE_VIDE, problemeDe, saisieDe, type Formulaire } from '../vue.js';

export function useNouvellePromotion(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
  readonly l: LibellesPromotion;
}) {
  const client = useMemo(
    () => new ClientPromotions({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [f, setF] = useState<Formulaire>(FORMULAIRE_VIDE);
  const [apercu, setApercu] = useState<promotion.PromotionPreview | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);
  const cle = useRef<string>(crypto.randomUUID());

  const changer = useCallback((patch: Partial<Formulaire>) => {
    setF((x) => ({ ...x, ...patch }));
    setRefus(null);
    cle.current = crypto.randomUUID();
  }, []);

  const probleme = problemeDe(o.l, f, new Date());

  useEffect(() => {
    // Aperçu seulement d'une saisie valable (la confirmation R-U12 mise à part).
    if (problemeDe(o.l, { ...f, confirmeForte: true }, new Date())) {
      setApercu(null);
      return;
    }
    const t = setTimeout(() => {
      client.apercu(saisieDe(f, new Date())).then(setApercu, () => setApercu(null));
    }, 400);
    return () => clearTimeout(t);
  }, [client, f, o.l]);

  /** Rend la promotion créée, ou `null` (le refus est affiché). */
  const lancer = useCallback(async (): Promise<promotion.Promotion | null> => {
    setEnvoi(true);
    setRefus(null);
    try {
      return await client.lancer(saisieDe(f, new Date()), cle.current);
    } catch (e) {
      if (e instanceof Offline) setRefus(o.l.horsLigne);
      else if (e instanceof ApiRequestFailed) setRefus(e.body?.message ?? o.l.erreur);
      else setRefus(o.l.erreur);
      return null;
    } finally {
      setEnvoi(false);
    }
  }, [client, f, o.l]);

  return { f, changer, apercu, probleme, envoi, refus, lancer };
}

export type UseNouvellePromotion = ReturnType<typeof useNouvellePromotion>;
