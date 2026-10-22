/** « /article/:id » — F1.11, la fiche publique d'un article. Sans compte. */
import { useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import {
  EcranFichePublique,
  LIBELLES_VITRINE,
  useClientVitrine,
  useFiche,
} from '../../src/features/vitrine/index.js';
import { baseApi } from '../../src/noyau/config.js';
import { useEconomie } from '../../src/noyau/EconomieContexte.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function FichePublique() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { langue } = useLangue();
  const client = useClientVitrine(BASE, langue);
  const fiche = useFiche(client, String(id));
  const ecran = screenLanguage(langue);
  return (
    <EcranFichePublique
      l={LIBELLES_VITRINE[ecran]}
      langue={ecran}
      lecture={fiche.lecture}
      largeur={useWindowDimensions().width}
      economie={useEconomie().actif}
      surReessayer={fiche.recharger}
      surBoutique={(ref) => router.push({ pathname: '/b/[ref]', params: { ref } })}
      surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
