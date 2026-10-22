/** « /boutique/delai » — F5.9 (RD-2), le délai d'expédition annoncé par la boutique. */
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Offline } from '@jp/identite';

import { EcranDelai, useBoutique, useCatalogue } from '../../src/features/catalogue/index.js';
import { PALETTE } from '../../src/composants/theme.js';

export default function Delai() {
  const { client, l } = useCatalogue();
  const boutique = useBoutique(client);
  if (boutique.etat.etat === 'chargement') {
    return <View style={{ flex: 1, backgroundColor: PALETTE.fond }} />;
  }
  // Comme la présentation : l'écran ne s'ouvre qu'avec la valeur enregistrée.
  if (boutique.etat.etat !== 'pret' || !boutique.etat.donnee) {
    return (
      <View
        style={{ flex: 1, backgroundColor: PALETTE.fond, padding: 24, justifyContent: 'center' }}
      >
        <Text style={{ color: PALETTE.texte, fontSize: 16, textAlign: 'center' }}>
          {boutique.etat.etat === 'erreur' && boutique.etat.erreur instanceof Offline
            ? l.horsLigne
            : l.erreurInconnue}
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
    <EcranDelai
      l={l}
      client={client}
      initiale={boutique.etat.donnee}
      surRetour={() => router.back()}
    />
  );
}
