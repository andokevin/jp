/** « /boutique/commandes/bordereau/:id » — F5.1, le bordereau d'une commande reçue. */
import { router, useLocalSearchParams } from 'expo-router';

import { useCatalogue } from '../../../../src/features/catalogue/index.js';
import {
  EcranBordereau,
  LIBELLES_COMMANDE,
  useBordereau,
} from '../../../../src/features/commande/index.js';

export default function Bordereau() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { acces, langue } = useCatalogue();
  const bordereau = useBordereau(acces, String(id));
  return (
    <EcranBordereau
      l={LIBELLES_COMMANDE[langue]}
      bordereau={bordereau}
      surRetour={() => router.back()}
    />
  );
}
