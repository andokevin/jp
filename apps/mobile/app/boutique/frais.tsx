/** « /boutique/frais » — F3.5, les frais de livraison de la propriétaire. */
import { router } from 'expo-router';

import { useCatalogue } from '../../src/features/catalogue/index.js';
import { EcranTarifs, LIBELLES_FRAIS, useTarifs } from '../../src/features/livraison/index.js';

export default function Frais() {
  const { acces, langue } = useCatalogue();
  const tarifs = useTarifs(acces);
  return <EcranTarifs l={LIBELLES_FRAIS[langue]} tarifs={tarifs} surRetour={() => router.back()} />;
}
