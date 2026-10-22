/** « /boutique/stock » — F1.6 : le stock de la boutique, le plus bas d'abord. */
import { router } from 'expo-router';

import { EcranStock, useCatalogue } from '../../src/features/catalogue/index.js';

export default function Stock() {
  const { client, l } = useCatalogue();
  return <EcranStock l={l} client={client} surRetour={() => router.back()} />;
}
