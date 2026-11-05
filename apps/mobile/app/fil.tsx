/** « /fil » — V2-5 (F7.17) : le fil des boutiques suivies. Compte requis. */
import { useCallback, useRef } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { EcranFil, LIBELLES_FIL, useFil } from '../src/features/fil/index.js';
import { AvecSession } from '../src/noyau/AvecSession.js';
import { baseApi } from '../src/noyau/config.js';
import { useEconomie } from '../src/noyau/EconomieContexte.js';
import { useLangue } from '../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Fil() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const ecran = screenLanguage(langue);
  const token = useRef(props.lireJeton).current;
  const f = useFil({ base: BASE, language: langue, token });
  // Relu à chaque retour sur l'écran : un abonnement pris entre-temps compte tout de suite.
  const { lire } = f;
  const premier = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (premier.current) {
        premier.current = false;
        return;
      }
      lire();
    }, [lire]),
  );
  return (
    <EcranFil
      l={LIBELLES_FIL[ecran]}
      langue={ecran}
      etat={f.etat}
      economie={useEconomie().actif}
      surActualiser={f.lire}
      surArticle={(id) => router.push({ pathname: '/article/[id]', params: { id } })}
      surBoutique={(ref) => router.push({ pathname: '/b/[ref]', params: { ref } })}
      surDirect={(id) => router.push({ pathname: '/direct/[id]', params: { id } })}
      surAbonnements={() => router.push('/abonnements')}
      surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
