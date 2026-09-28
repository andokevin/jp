/**
 * La route « /blocages » — F0.12. Même câblage que « /profil » : la session
 * est relue au trousseau ; sans session, retour à « / ».
 */
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { EcranBlocages, useBlocages } from '../src/features/reglages/index.js';
import { useLangue } from '../src/noyau/LangueContexte.js';
import { PALETTE } from '../src/composants/theme.js';
import { baseApi } from '../src/noyau/config.js';
import { etatSession } from '../src/noyau/session.js';
import { secret } from '../src/noyau/stockage.js';

const BASE = baseApi(process.env);

export default function Blocages() {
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
  return <Liste lireJeton={() => jeton.current} />;
}

/**
 * Monté seulement une fois la session lue : `useBlocages` charge au montage,
 * et un chargement sans jeton rendrait un 401 affiché comme une erreur.
 */
function Liste({ lireJeton }: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  // Une référence stable : `useBlocages` reconstruit son client quand
  // `token` change d'identité.
  const token = useRef(lireJeton).current;
  const liste = useBlocages({ base: BASE, language: langue, token });
  return (
    <EcranBlocages langue={screenLanguage(langue)} liste={liste} surRetour={() => router.back()} />
  );
}
