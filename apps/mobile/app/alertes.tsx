/** « /alertes » — V2-7 (F7.4) : mes alertes de retour en stock. Compte requis. */
import { useRef } from 'react';
import { router } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { EcranMesAlertes, LIBELLES_ALERTES, useMesAlertes } from '../src/features/alertes/index.js';
import { AvecSession } from '../src/noyau/AvecSession.js';
import { baseApi } from '../src/noyau/config.js';
import { useLangue } from '../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Alertes() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const a = useMesAlertes({ base: BASE, language: langue, token });
  return (
    <EcranMesAlertes
      l={LIBELLES_ALERTES[screenLanguage(langue)]}
      etat={a.etat}
      surArticle={(id) => router.push({ pathname: '/article/[id]', params: { id } })}
      surAnnuler={(x) => void a.annuler(x)}
      surRelire={a.lire}
      surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
