/**
 * La route « /verification » — F0.6
 *
 * Elle ne décide rien du parcours : elle branche l'écran sur les deux choses
 * que seul le point d'entrée connaît — l'URL de l'API gravée à la construction,
 * et le jeton rangé dans le trousseau de l'appareil.
 *
 * **Le jeton est lu une fois puis rendu par une fonction**, pas capturé dans
 * une variable : le client le redemande à chaque requête *(voir
 * `verification-api.ts`)*, et une vérification dure assez longtemps pour qu'il
 * ait le temps de tourner. Ce que cette route ne fait pas encore, c'est le
 * RENOUVELER — la rotation silencieuse arrive avec le frontend F0.2. D'ici là,
 * un jeton expiré pendant le parcours ramène à l'écran de connexion, ce qui est
 * le comportement de tout le reste de l'application.
 */
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { EcranVerification } from '../src/features/verification/index.js';
import { useLangue } from '../src/noyau/LangueContexte.js';
import { PALETTE, SERIF } from '../src/composants/theme.js';
import { baseApi } from '../src/noyau/config.js';
import { etatSession } from '../src/noyau/session.js';
import { secret } from '../src/noyau/stockage.js';

const BASE = baseApi(process.env);

export default function Verification() {
  const { langue } = useLangue();
  const jeton = useRef<string | null>(null);
  const [pret, setPret] = useState(false);

  useEffect(() => {
    let vivant = true;
    void etatSession(secret).then((session) => {
      if (!vivant) return;
      if (session.quoi !== 'ouverte') {
        // Pas de session : rien à vérifier. On renvoie à la racine, qui sait
        // ouvrir l'écran de connexion et dire pourquoi.
        router.replace('/');
        return;
      }
      jeton.current = session.token;
      setPret(true);
    });
    return () => {
      vivant = false;
    };
  }, []);

  if (!pret) return <Attente />;

  return (
    <EcranVerification
      base={BASE}
      token={() => jeton.current}
      initialLanguage={langue}
      onRetour={() => router.back()}
      // Le catalogue est la tranche 1 : tant qu'il n'existe pas, le bouton
      // « Mettre un article en vente » n'est pas rendu — un bouton qui ne mène
      // nulle part est pire que son absence.
    />
  );
}

/** La lecture du trousseau dure quelques millisecondes : le wordmark suffit. */
function Attente() {
  return (
    <View style={styles.attente}>
      <Text style={styles.marque}>
        JP<Text style={styles.marqueSuite}> — Je prends</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  attente: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.fond,
  },
  marque: { fontFamily: SERIF, fontSize: 19, fontWeight: '600', color: PALETTE.identite },
  marqueSuite: { fontWeight: '400' },
});
