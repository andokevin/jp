/** La route « /compte » — A · Mon compte (F0.11). Elle ne fait que brancher la navigation. */
import { router } from 'expo-router';

import { EcranCompte } from '../../src/features/reglages/index.js';

export default function Compte() {
  return (
    <EcranCompte
      surRetour={() => router.back()}
      surDesactiver={() => router.push('/compte/desactivation')}
      surSupprimer={() => router.push('/compte/suppression')}
      surProgrammee={() => router.push('/compte/programmee')}
      surJuridique={(doc) => router.push({ pathname: '/juridique/[doc]', params: { doc } })}
    />
  );
}
