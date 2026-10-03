/** La route « /compte/desactivation » — B (F0.11). Succès : B est retiré, A se montre. */
import { router } from 'expo-router';

import { EcranDesactivation } from '../../src/features/reglages/index.js';

export default function Desactivation() {
  return <EcranDesactivation surRetour={() => router.back()} surTermine={() => router.back()} />;
}
