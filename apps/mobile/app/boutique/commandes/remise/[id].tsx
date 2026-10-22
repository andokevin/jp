/** « /boutique/commandes/remise/:id » — F5.11, le fil de remise vu par la boutique. */
import { router, useLocalSearchParams } from 'expo-router';

import { useCatalogue } from '../../../../src/features/catalogue/index.js';
import {
  EcranRemise,
  LIBELLES_COMMANDE,
  useRemise,
} from '../../../../src/features/commande/index.js';

export default function RemiseBoutique() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { acces, langue } = useCatalogue();
  const remise = useRemise(acces, String(id));
  return (
    <EcranRemise
      l={LIBELLES_COMMANDE[langue]}
      remise={remise}
      pourBoutique
      surRetour={() => router.back()}
    />
  );
}
