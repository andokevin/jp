/** V2-11 (F7.6) — « Mes paliers » : lire, modifier, activer ou désactiver. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { loyalty } from '@jp/contracts';
import type { Language } from '@jp/i18n';
import { ApiRequestFailed, Offline } from '@jp/identite';

import { ClientFidelite } from '../api.js';
import type { LibellesFidelite } from '../libelles.js';
import { problemeDe, versEnvoi, versSaisie, type PalierSaisi } from '../vue.js';

export function usePaliers(o: {
  readonly base: string;
  readonly language: Language;
  readonly token: () => string | null;
  readonly l: LibellesFidelite;
}) {
  const client = useMemo(
    () => new ClientFidelite({ base: o.base, language: o.language, token: o.token }),
    [o.base, o.language, o.token],
  );
  const [charge, setCharge] = useState<'chargement' | 'pret' | 'erreur'>('chargement');
  const [horsLigne, setHorsLigne] = useState(false);
  const [actifs, setActifs] = useState(true);
  const [paliers, setPaliers] = useState<readonly PalierSaisi[]>([]);
  const [envoi, setEnvoi] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);
  const [enregistre, setEnregistre] = useState(false);

  const appliquer = (t: loyalty.Tiers) => {
    setActifs(t.enabled);
    setPaliers(t.tiers.map(versSaisie));
  };

  const lire = useCallback(() => {
    setCharge('chargement');
    client.paliers().then(
      (t) => {
        appliquer(t);
        setCharge('pret');
      },
      (e: unknown) => {
        setHorsLigne(e instanceof Offline);
        setCharge('erreur');
      },
    );
  }, [client]);
  useEffect(() => lire(), [lire]);

  const envoiPrevu = versEnvoi(actifs, paliers);
  const probleme = problemeDe(o.l, envoiPrevu);

  const changer = useCallback((i: number, patch: Partial<PalierSaisi>) => {
    setPaliers((x) => x.map((p, k) => (k === i ? { ...p, ...patch } : p)));
    setEnregistre(false);
  }, []);
  const ajouter = useCallback(() => {
    setPaliers((x) =>
      x.length >= loyalty.PALIERS_MAX ? x : [...x, { name: '', commandes: '0', montant: '0' }],
    );
    setEnregistre(false);
  }, []);
  const retirer = useCallback((i: number) => {
    setPaliers((x) => (x.length <= loyalty.PALIERS_MIN ? x : x.filter((_, k) => k !== i)));
    setEnregistre(false);
  }, []);

  const enregistrer = useCallback(async () => {
    setEnvoi(true);
    setRefus(null);
    try {
      appliquer(await client.fixerPaliers(versEnvoi(actifs, paliers)));
      setEnregistre(true);
    } catch (e) {
      if (e instanceof Offline) setRefus(o.l.horsLigne);
      else if (e instanceof ApiRequestFailed) setRefus(e.body?.message ?? o.l.erreur);
      else setRefus(o.l.erreur);
    } finally {
      setEnvoi(false);
    }
  }, [client, actifs, paliers, o.l]);

  return {
    charge,
    horsLigne,
    lire,
    actifs,
    basculer: (v: boolean) => {
      setActifs(v);
      setEnregistre(false);
    },
    paliers,
    changer,
    ajouter,
    retirer,
    probleme,
    envoi,
    refus,
    enregistre,
    enregistrer,
  };
}

export type UsePaliers = ReturnType<typeof usePaliers>;
