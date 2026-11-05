/** « /abonnements » — V2-3 (F7.15) : les boutiques suivies. Compte requis. */
import { useRef } from 'react';
import { router } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import {
  EcranMesAbonnements,
  LIBELLES_ABONNEMENTS,
  useMesAbonnements,
} from '../src/features/abonnements/index.js';
import { AvecSession } from '../src/noyau/AvecSession.js';
import { baseApi } from '../src/noyau/config.js';
import { useLangue } from '../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Abonnements() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const liste = useMesAbonnements({ base: BASE, language: langue, token });
  return (
    <EcranMesAbonnements
      l={LIBELLES_ABONNEMENTS[screenLanguage(langue)]}
      liste={liste}
      surBoutique={(slug) => router.push({ pathname: '/b/[ref]', params: { ref: slug } })}
      surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
