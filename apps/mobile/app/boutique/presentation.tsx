/** « /boutique/presentation » — F1.11 (D3), le texte « À propos » de la vitrine. */
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Offline } from '@jp/identite';

import {
  EcranPresentation,
  useBoutique,
  useCatalogue,
} from '../../src/features/catalogue/index.js';
import { PALETTE } from '../../src/composants/theme.js';

export default function Presentation() {
  const { client, l } = useCatalogue();
  const boutique = useBoutique(client);
  if (boutique.etat.etat === 'chargement') {
    return <View style={{ flex: 1, backgroundColor: PALETTE.fond }} />;
  }
  // Revue — l'éditeur ne s'ouvre QU'AVEC le texte enregistré : ouvert vide
  // après un échec de lecture, un « Enregistrer » effacerait la présentation.
  if (boutique.etat.etat !== 'pret') {
    return (
      <View
        style={{ flex: 1, backgroundColor: PALETTE.fond, padding: 24, justifyContent: 'center' }}
      >
        <Text style={{ color: PALETTE.texte, fontSize: 16, textAlign: 'center' }}>
          {boutique.etat.erreur instanceof Offline ? l.horsLigne : l.erreurInconnue}
        </Text>
        <Pressable
          onPress={boutique.recharger}
          accessibilityRole="button"
          style={{ minHeight: 48, justifyContent: 'center', alignItems: 'center' }}
        >
          <Text style={{ color: PALETTE.texte, fontSize: 16, textDecorationLine: 'underline' }}>
            {l.reessayer}
          </Text>
        </Pressable>
      </View>
    );
  }
  return (
    <EcranPresentation
      l={l}
      client={client}
      initiale={boutique.etat.donnee?.description ?? null}
      surRetour={() => router.back()}
    />
  );
}
