/**
 * « /b/:ref » — F1.11, la vitrine publique d'une boutique (identifiant ou
 * slug). Sans compte : aucune session n'est lue ici.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import {
  EcranVitrine,
  LIBELLES_VITRINE,
  useClientVitrine,
} from '../../src/features/vitrine/index.js';
import { baseApi } from '../../src/noyau/config.js';
import { useEconomie } from '../../src/noyau/EconomieContexte.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Vitrine() {
  const { ref } = useLocalSearchParams<{ ref: string }>();
  const { langue } = useLangue();
  const client = useClientVitrine(BASE, langue);
  const ecran = screenLanguage(langue);
  return (
    <EcranVitrine
      // Revue — une autre boutique dans le même écran (`setParams`) repart
      // de zéro : onglets, pages et position ne passent pas de l'une à l'autre.
      key={String(ref)}
      l={LIBELLES_VITRINE[ecran]}
      langue={ecran}
      client={client}
      refBoutique={String(ref)}
      economie={useEconomie().actif}
      surOuvrirArticle={(id) => router.push({ pathname: '/article/[id]', params: { id } })}
      surRetour={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
