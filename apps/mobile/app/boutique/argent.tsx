/** « /boutique/argent » — lot MVP 6, ce que JP doit à la boutique. */
import { router } from 'expo-router';

import { EcranArgent, useArgent, useCatalogue } from '../../src/features/catalogue/index.js';
import { dateHeure, LIBELLES_COMMANDE } from '../../src/features/commande/index.js';

export default function Argent() {
  const { client, l, langue } = useCatalogue();
  const argent = useArgent(client);
  return (
    <EcranArgent
      l={l}
      argent={argent}
      date={(iso) => dateHeure(iso, LIBELLES_COMMANDE[langue])}
      surRetour={() => router.back()}
    />
  );
}
