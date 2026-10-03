/** La route « /compte/programmee » — D (F0.11). Plus de suppression : D est retiré, A se montre. */
import { useCallback } from 'react';
import { router } from 'expo-router';

import { EcranSuppressionProgrammee } from '../../src/features/reglages/index.js';

export default function Programmee() {
  // `dismissTo` et non `back` : arrivé par le bandeau de l'accueil, D est seul
  // dans la pile `compte/` et `back` ramènerait à l'accueil. `dismissTo`
  // revient à A s'il est dans la pile, et le met à la place de D sinon.
  const versCompte = useCallback(() => router.dismissTo('/compte'), []);
  return (
    <EcranSuppressionProgrammee surRetour={() => router.back()} surPlusProgrammee={versCompte} />
  );
}
