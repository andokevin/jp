/** « /commande/avis/:id » — F6.1, l'avis sur une commande reçue. Compte requis. */
import { useRef } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { EcranAvis, LIBELLES_LITIGE, useAvis } from '../../../src/features/litige/index.js';
import { AvecSession } from '../../../src/noyau/AvecSession.js';
import { baseApi } from '../../../src/noyau/config.js';
import { useLangue } from '../../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Avis() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AvecSession>{(lire) => <Vue id={String(id)} lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly id: string; readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const avis = useAvis({ base: BASE, language: langue, token }, props.id);
  return (
    <EcranAvis
      l={LIBELLES_LITIGE[screenLanguage(langue)]}
      avis={avis}
      surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
