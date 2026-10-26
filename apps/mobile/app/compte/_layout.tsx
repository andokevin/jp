/**
 * La pile « Mon compte » — F0.11
 *
 * Elle monte **une fois** le fournisseur d'état du compte *(voir
 * `features/reglages/contexte.tsx`)* : A, B, C et D en sont quatre vues, et le
 * 202 de C doit être vu par D sans second `GET`.
 *
 * La session vient de `useSessionOuverte` (le trousseau, puis le client F0.2) :
 * une rotation faite pour la preuve d'identité profite aussi aux appels du
 * compte.
 */
import { View } from 'react-native';
import { Stack } from 'expo-router';

import { FournisseurCompte } from '../../src/features/reglages/index.js';
import { PALETTE } from '../../src/composants/theme.js';
import { baseApi } from '../../src/noyau/config.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';
import { useSessionOuverte } from '../../src/noyau/useSessionOuverte.js';

const BASE = baseApi(process.env);

export default function PileCompte() {
  const session = useSessionOuverte();
  const { langue } = useLangue();

  if (!session) return <View style={{ flex: 1, backgroundColor: PALETTE.fond }} />;

  return (
    <FournisseurCompte
      base={BASE}
      language={langue}
      token={session.token}
      client={session.client}
      email={session.compte?.email ?? null}
      aUnMotDePasse={session.compte?.aUnMotDePasse ?? false}
    >
      <Stack screenOptions={{ headerShown: false }} />
    </FournisseurCompte>
  );
}
