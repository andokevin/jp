/** La route « /commande/:id » — F3.7, une commande de l'acheteuse. Compte requis. */
import { useRef } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import {
  EcranCommande,
  LIBELLES_COMMANDE,
  useCommande,
} from '../../src/features/commande/index.js';
import { AvecSession } from '../../src/noyau/AvecSession.js';
import { baseApi } from '../../src/noyau/config.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Commande() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AvecSession>{(lire) => <Vue id={String(id)} lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly id: string; readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const commande = useCommande({ base: BASE, language: langue, token }, props.id);
  return (
    <EcranCommande
      l={LIBELLES_COMMANDE[screenLanguage(langue)]}
      commande={commande}
      surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
