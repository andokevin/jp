/** « /boutique/abonnees » — V2-3 (F7.15) : les abonnées de ma boutique. */
import { useRef } from 'react';
import { router } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import {
  EcranMesAbonnees,
  LIBELLES_ABONNEMENTS,
  useMesAbonnees,
} from '../../src/features/abonnements/index.js';
import { AvecSession } from '../../src/noyau/AvecSession.js';
import { baseApi } from '../../src/noyau/config.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Abonnees() {
  return <AvecSession>{(lire) => <Vue lireJeton={lire} />}</AvecSession>;
}

function Vue(props: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(props.lireJeton).current;
  const abonnees = useMesAbonnees({ base: BASE, language: langue, token });
  return (
    <EcranMesAbonnees
      l={LIBELLES_ABONNEMENTS[screenLanguage(langue)]}
      etat={abonnees.etat}
      surRecharger={abonnees.recharger}
      surSuite={() => void abonnees.suite()}
      surRetour={() => router.back()}
    />
  );
}
