/**
 * « /appareils » — F0.2, les appareils connectés. Compte requis.
 *
 * Était une vue interne de « / » ; route à part depuis les onglets, pour
 * qu'on y arrive depuis « Moi » et que le retour arrière y ramène.
 */
import { useEffect } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { AppareilsConnectes } from '../src/features/reglages/index.js';
import { PALETTE } from '../src/composants/theme.js';
import { useLangue } from '../src/noyau/LangueContexte.js';
import { useSessionOuverte } from '../src/noyau/useSessionOuverte.js';

export default function Appareils() {
  const session = useSessionOuverte();
  const { langue } = useLangue();

  // Sans compte mémorisé, l'écran de preuve ne saurait ni quoi proposer ni où
  // envoyer un code : on ne l'ouvre pas (réinstallation partielle).
  const sansCompte = session !== null && session.compte === null;
  useEffect(() => {
    if (sansCompte) router.replace('/moi');
  }, [sansCompte]);

  if (!session?.compte) return <View style={{ flex: 1, backgroundColor: PALETTE.fond }} />;

  return (
    <AppareilsConnectes
      client={session.client}
      language={screenLanguage(langue)}
      email={session.compte.email}
      aUnMotDePasse={session.compte.aUnMotDePasse}
      surRetour={() => (router.canGoBack() ? router.back() : router.replace('/moi'))}
      // Rotation refusée : les secrets sont déjà effacés ; « / » dit pourquoi.
      surSessionPerdue={(motif) =>
        router.replace({
          pathname: '/',
          params: { motif: motif === 'reutilisation' ? 'fermee' : 'perimee' },
        })
      }
    />
  );
}
