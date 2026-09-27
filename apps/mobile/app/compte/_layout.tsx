/**
 * La pile « Mon compte » — F0.11
 *
 * Elle monte **une fois** le fournisseur d'état du compte *(voir
 * `features/reglages/contexte.tsx`)* : A, B, C et D en sont quatre vues, et le
 * 202 de C doit être vu par D sans second `GET`.
 *
 * Même lecture du trousseau que `app/verification.tsx` : le jeton est lu une
 * fois puis rendu par une fonction, que le client rappelle à chaque requête.
 */
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, Stack } from 'expo-router';
import { getLocales } from 'expo-localization';

import { FournisseurCompte } from '../../src/features/reglages/index.js';
import { PALETTE } from '../../src/composants/theme.js';
import { baseApi } from '../../src/noyau/config.js';
import { langueDepuisEtiquettes } from '../../src/noyau/langue.js';
import { compteLocal, etatSession } from '../../src/noyau/session.js';
import { ordinaire, secret } from '../../src/noyau/stockage.js';

const BASE = baseApi(process.env);

export default function PileCompte() {
  const jeton = useRef<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [pret, setPret] = useState(false);

  useEffect(() => {
    let vivant = true;
    void (async () => {
      const session = await etatSession(secret);
      if (!vivant) return;
      if (session.quoi !== 'ouverte') {
        router.replace('/');
        return;
      }
      jeton.current = session.token;
      // L'adresse mémorisée par F0.2 à l'ouverture de session (`memoriserCompte`).
      const adresse = (await compteLocal(ordinaire))?.email ?? null;
      if (!vivant) return;
      setEmail(adresse);
      setPret(true);
    })();
    return () => {
      vivant = false;
    };
  }, []);

  if (!pret) return <View style={{ flex: 1, backgroundColor: PALETTE.fond }} />;

  return (
    <FournisseurCompte
      base={BASE}
      language={langueDepuisEtiquettes(getLocales().map((l) => l.languageTag))}
      token={() => jeton.current}
      email={email}
    >
      <Stack screenOptions={{ headerShown: false }} />
    </FournisseurCompte>
  );
}
