/**
 * « /boutique » — F1.1 : sans boutique, l'ouvrir ; avec, « Mes articles ».
 * La liste est relue à chaque retour sur l'écran.
 */
import { useCallback, useRef } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import {
  EcranMesArticles,
  EcranOuvrirBoutique,
  useBoutique,
  useCatalogue,
  useMesArticles,
} from '../../src/features/catalogue/index.js';
import { PALETTE } from '../../src/composants/theme.js';

export default function Boutique() {
  const { client, l } = useCatalogue();
  const boutique = useBoutique(client);
  if (boutique.etat.etat === 'chargement') {
    return <View style={{ flex: 1, backgroundColor: PALETTE.fond }} />;
  }
  if (boutique.etat.etat === 'pret' && boutique.etat.donnee === null) {
    return (
      <EcranOuvrirBoutique
        l={l}
        client={client}
        surOuverte={() => boutique.recharger()}
        surRetour={() => router.back()}
      />
    );
  }
  return (
    <Liste titre={boutique.etat.etat === 'pret' ? boutique.etat.donnee!.name : l.mesArticles} />
  );
}

function Liste({ titre }: { readonly titre: string }) {
  const { client, l } = useCatalogue();
  const liste = useMesArticles(client);
  const premier = useRef(true);
  const { recharger } = liste;
  useFocusEffect(
    useCallback(() => {
      if (premier.current) {
        premier.current = false;
        return;
      }
      recharger();
    }, [recharger]),
  );
  return (
    <EcranMesArticles
      l={l}
      titre={titre}
      liste={liste.etat}
      surRecharger={recharger}
      surNouvel={() => router.push('/boutique/nouveau')}
      surExpress={() => router.push('/boutique/express')}
      surStock={() => router.push('/boutique/stock')}
      surOuvrir={(id) => router.push({ pathname: '/boutique/[id]', params: { id } })}
      surRetour={() => router.back()}
    />
  );
}
