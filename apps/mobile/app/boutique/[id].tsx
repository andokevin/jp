/** « /boutique/:id » — F1.1 : rouvrir un article pour le modifier. */
import { useCallback } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { EcranArticle, useCatalogue, useCharge } from '../../src/features/catalogue/index.js';
import { PALETTE } from '../../src/composants/theme.js';

export default function ModifierArticle() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client, l, langue } = useCatalogue();
  const lire = useCallback(() => client.lire(String(id)), [client, id]);
  const fiche = useCharge(lire);
  if (fiche.etat.etat !== 'pret') {
    return (
      <View style={{ flex: 1, backgroundColor: PALETTE.fond, padding: 16 }}>
        {fiche.etat.etat === 'erreur' ? (
          <Text>{l.erreurInconnue}</Text>
        ) : (
          <Text>{l.chargement}</Text>
        )}
      </View>
    );
  }
  return (
    <EcranArticle
      l={l}
      langue={langue}
      client={client}
      existant={fiche.etat.donnee}
      surEnregistre={() => router.back()}
      surRetour={() => router.back()}
      // V2-2 (F1.8) — la copie s'ouvre à la place de l'original.
      surDuplique={(copie) =>
        router.replace({ pathname: '/boutique/[id]', params: { id: copie.id } })
      }
    />
  );
}
