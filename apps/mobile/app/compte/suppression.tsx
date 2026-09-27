/**
 * La route « /compte/suppression » — C (F0.11).
 *
 * Deux sorties REMPLACENT C au lieu de l'empiler *(design §1, navigation)* :
 * vers B (le retour ramène à A, pas à C) et vers D (le retour depuis D ne
 * ramène jamais à la saisie). Les liens des cartes bloquantes ne sont pas
 * branchés : commandes et studio n'ont pas encore d'écran.
 */
import { useCallback } from 'react';
import { router } from 'expo-router';

import { EcranSuppression } from '../../src/features/reglages/index.js';

export default function Suppression() {
  // Stable : l'écran l'appelle depuis un effet, qui ne doit pas se rejouer à chaque rendu.
  const versProgrammee = useCallback(() => router.replace('/compte/programmee'), []);
  return (
    <EcranSuppression
      surRetour={() => router.back()}
      surAlternative={() => router.replace('/compte/desactivation')}
      surProgrammee={versProgrammee}
    />
  );
}
