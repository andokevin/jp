/** « /notifications » — lot MVP 3, la boîte de notifications. Compte requis. */
import { useRef } from 'react';
import { router } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import {
  ecranDe,
  EcranNotifications,
  LIBELLES_NOTIFICATIONS,
  useNotifications,
} from '../src/features/notifications/index.js';
import { AvecSession } from '../src/noyau/AvecSession.js';
import { baseApi } from '../src/noyau/config.js';
import { useLangue } from '../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Notifications() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const boite = useNotifications({ base: BASE, language: langue, token });
  return (
    <EcranNotifications
      l={LIBELLES_NOTIFICATIONS[screenLanguage(langue)]}
      boite={boite}
      surOuvrir={(n) => {
        const ecran = ecranDe(n.target);
        if (ecran) router.push(ecran as never);
      }}
      surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
