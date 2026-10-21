/** « /commande/remise/:id » — F5.11, le fil de remise vu par l'acheteuse. Compte requis. */
import { useRef } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { EcranRemise, LIBELLES_COMMANDE, useRemise } from '../../../src/features/commande/index.js';
import { AvecSession } from '../../../src/noyau/AvecSession.js';
import { baseApi } from '../../../src/noyau/config.js';
import { useLangue } from '../../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Remise() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AvecSession>{(lire) => <Vue id={String(id)} lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly id: string; readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const remise = useRemise({ base: BASE, language: langue, token }, props.id);
  return (
    <EcranRemise
      l={LIBELLES_COMMANDE[screenLanguage(langue)]}
      remise={remise}
      pourBoutique={false}
      surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
