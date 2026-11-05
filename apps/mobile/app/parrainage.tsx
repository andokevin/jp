/** « /parrainage » — V2-9 (F7.12) : mes codes, mes bons, « J'ai un code ». Compte requis. */
import { useRef } from 'react';
import { router } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import {
  EcranParrainage,
  LIBELLES_PARRAINAGE,
  useParrainage,
} from '../src/features/parrainage/index.js';
import { AvecSession } from '../src/noyau/AvecSession.js';
import { baseApi } from '../src/noyau/config.js';
import { useLangue } from '../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Parrainage() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const l = LIBELLES_PARRAINAGE[screenLanguage(langue)];
  const p = useParrainage({ base: BASE, language: langue, token, l });
  return (
    <EcranParrainage
      l={l}
      p={p}
      surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
