/** La route « /commandes » — F3.7, les commandes de l'acheteuse. Compte requis. */
import { useRef } from 'react';
import { router } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { EcranCommandes, LIBELLES_COMMANDE, useCommandes } from '../src/features/commande/index.js';
import { AvecSession } from '../src/noyau/AvecSession.js';
import { baseApi } from '../src/noyau/config.js';
import { useLangue } from '../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Commandes() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const commandes = useCommandes({ base: BASE, language: langue, token });
  return (
    <EcranCommandes
      l={LIBELLES_COMMANDE[screenLanguage(langue)]}
      commandes={commandes}
      surOuvrir={(id) => router.push({ pathname: '/commande/[id]', params: { id } })}
      surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
