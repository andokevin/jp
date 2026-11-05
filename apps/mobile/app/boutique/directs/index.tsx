/** « /boutique/directs » — V2-4a (F2.1) : mes directs, et en préparer un. */
import { useCallback, useRef } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import {
  EcranMesDirects,
  LIBELLES_DIRECT,
  useMesDirects,
} from '../../../src/features/direct/index.js';
import { AvecSession } from '../../../src/noyau/AvecSession.js';
import { baseApi } from '../../../src/noyau/config.js';
import { useLangue } from '../../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function MesDirects() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const liste = useMesDirects({ base: BASE, language: langue, token });
  const l = LIBELLES_DIRECT[screenLanguage(langue)];
  const { recharger } = liste;
  useFocusEffect(useCallback(() => recharger(), [recharger]));
  return (
    <EcranMesDirects
      l={l}
      etat={liste.etat}
      quand={(iso) => {
        const d = new Date(iso);
        const deux = (n: number) => String(n).padStart(2, '0');
        return `${deux(d.getDate())}/${deux(d.getMonth() + 1)} ${deux(d.getHours())}:${deux(d.getMinutes())}`;
      }}
      surPreparer={() => router.push('/boutique/directs/nouveau')}
      surOuvrir={(id) => router.push({ pathname: '/boutique/directs/[id]', params: { id } })}
      surRecharger={recharger}
      surRetour={() => router.back()}
    />
  );
}
