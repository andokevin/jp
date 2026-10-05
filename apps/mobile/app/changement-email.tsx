/**
 * La route « /changement-email » — F0.15. Même câblage que « /blocages » :
 * la session est relue au trousseau ; sans session, retour à « / ».
 */
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { EcranChangementEmail, useChangementEmail } from '../src/features/reglages/index.js';
import { useLangue } from '../src/noyau/LangueContexte.js';
import { PALETTE } from '../src/composants/theme.js';
import { baseApi } from '../src/noyau/config.js';
import { changerEmailCompte, etatSession } from '../src/noyau/session.js';
import { ordinaire, secret } from '../src/noyau/stockage.js';

const BASE = baseApi(process.env);

export default function ChangementEmail() {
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
  return <Parcours lireJeton={() => jeton.current} />;
}

/** Monté une fois la session lue : le hook charge la demande ouverte au montage. */
function Parcours({ lireJeton }: { readonly lireJeton: () => string | null }) {
  const { langue } = useLangue();
  const token = useRef(lireJeton).current;
  const changement = useChangementEmail({
    base: BASE,
    language: langue,
    token,
    // La session reste (spec D6) ; l'adresse rangée sur l'appareil suit.
    surChange: (email) => void changerEmailCompte(ordinaire, email),
  });
  return (
    <EcranChangementEmail
      langue={screenLanguage(langue)}
      changement={changement}
      surRetour={() => router.back()}
      surRecuperation={() => router.push('/recuperation')}
      surFin={() => router.back()}
    />
  );
}
