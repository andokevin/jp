/** « /boutique/clientes » — V2-11 (F7.5) : mes clientes, relues au retour sur l'écran. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import type { loyalty } from '@jp/contracts';
import { screenLanguage } from '@jp/identite';

import {
  ClientFidelite,
  EcranClientes,
  INACTIVES_JOURS,
  LIBELLES_FIDELITE,
  useClientes,
} from '../../../src/features/fidelite/index.js';
import { AvecSession } from '../../../src/noyau/AvecSession.js';
import { baseApi } from '../../../src/noyau/config.js';
import { useLangue } from '../../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Clientes() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const c = useClientes({ base: BASE, language: langue, token, inactivesJours: INACTIVES_JOURS });
  // Les paliers, pour le filtre.
  const client = useMemo(
    () => new ClientFidelite({ base: BASE, language: langue, token }),
    [langue, token],
  );
  const [paliers, setPaliers] = useState<readonly loyalty.Tier[]>([]);
  const lirePaliers = useCallback(() => {
    client.paliers().then(
      (t) => setPaliers(t.enabled ? t.tiers : []),
      () => setPaliers([]),
    );
  }, [client]);
  useEffect(() => lirePaliers(), [lirePaliers]);
  const premier = useRef(true);
  const { lire } = c;
  useFocusEffect(
    useCallback(() => {
      if (premier.current) {
        premier.current = false;
        return;
      }
      lire();
      lirePaliers();
    }, [lire, lirePaliers]),
  );
  return (
    <EcranClientes
      l={LIBELLES_FIDELITE[screenLanguage(langue)]}
      c={c}
      paliers={paliers}
      surCliente={(id) => router.push({ pathname: '/boutique/clientes/[id]', params: { id } })}
      surPaliers={() => router.push('/boutique/paliers')}
      surRetour={() => router.back()}
    />
  );
}
