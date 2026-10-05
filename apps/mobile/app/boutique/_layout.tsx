/**
 * La pile « /boutique » — F1.1
 *
 * Monte UNE fois le client du catalogue (`FournisseurCatalogue`) : la liste,
 * la fiche et la création express le partagent. Même lecture du trousseau que
 * `app/compte/_layout.tsx` : sans session, retour à « / ».
 */
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, Stack } from 'expo-router';

import { FournisseurCatalogue } from '../../src/features/catalogue/index.js';
import { PALETTE } from '../../src/composants/theme.js';
import { baseApi } from '../../src/noyau/config.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';
import { etatSession } from '../../src/noyau/session.js';
import { secret } from '../../src/noyau/stockage.js';

const BASE = baseApi(process.env);

export default function PileBoutique() {
  const { langue } = useLangue();
  const jeton = useRef<string | null>(null);
  const [pret, setPret] = useState(false);

  useEffect(() => {
    let vivant = true;
    void etatSession(secret).then((session) => {
      if (!vivant) return;
      if (session.quoi !== 'ouverte') {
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

  if (!pret) return <View style={{ flex: 1, backgroundColor: PALETTE.fond }} />;
  return (
    <FournisseurCatalogue base={BASE} language={langue} token={() => jeton.current}>
      <Stack screenOptions={{ headerShown: false }} />
    </FournisseurCatalogue>
  );
}
