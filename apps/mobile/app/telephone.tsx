/**
 * La route « /telephone » — F0.16. Même câblage que « /blocages » : la session
 * est relue au trousseau ; sans session, retour à « / ».
 */
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { EcranTelephone, useVerificationTelephone } from '../src/features/livraison/index.js';
import { useLangue } from '../src/noyau/LangueContexte.js';
import { PALETTE } from '../src/composants/theme.js';
import { baseApi } from '../src/noyau/config.js';
import { etatSession } from '../src/noyau/session.js';
import { secret } from '../src/noyau/stockage.js';

const BASE = baseApi(process.env);

export default function Telephone() {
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
  return <Champ lireJeton={() => jeton.current} />;
}

function Champ({ lireJeton }: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(lireJeton).current;
  const verification = useVerificationTelephone({ base: BASE, language: langue, token });
  return (
    <EcranTelephone
      langue={screenLanguage(langue)}
      verification={verification}
      surRetour={() => router.back()}
    />
  );
}
