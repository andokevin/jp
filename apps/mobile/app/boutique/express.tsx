/** « /boutique/express » — F1.1 (RA-4) : trois champs, en plein direct. */
import { router } from 'expo-router';

import { EcranExpress, useCatalogue } from '../../src/features/catalogue/index.js';

export default function Express() {
  const { client, l } = useCatalogue();
  return (
    <EcranExpress
      l={l}
      client={client}
      surCree={() => router.back()}
      surRetour={() => router.back()}
    />
  );
}
