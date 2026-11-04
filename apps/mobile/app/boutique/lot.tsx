/** « /boutique/lot » — V2-2 (F1.3) : un arrivage photographié, puis complété à la chaîne. */
import { router } from 'expo-router';

import { EcranLot, useCatalogue } from '../../src/features/catalogue/index.js';

export default function Lot() {
  const { client, l, langue } = useCatalogue();
  return (
    <EcranLot
      l={l}
      langue={langue}
      client={client}
      surFini={() => router.back()}
      surRetour={() => router.back()}
    />
  );
}
