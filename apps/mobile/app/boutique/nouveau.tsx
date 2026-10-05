/** « /boutique/nouveau » — F1.1 : la fiche d'un nouvel article. */
import { router } from 'expo-router';

import { EcranArticle, useCatalogue } from '../../src/features/catalogue/index.js';

export default function NouvelArticle() {
  const { client, l } = useCatalogue();
  return (
    <EcranArticle
      l={l}
      client={client}
      surEnregistre={() => router.back()}
      surRetour={() => router.back()}
    />
  );
}
