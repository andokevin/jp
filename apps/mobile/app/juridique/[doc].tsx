/** « /juridique/cgu » et « /juridique/confidentialite » — F13.7. Sans compte : lus avant de se connecter. */
import { router, useLocalSearchParams } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import {
  documentDe,
  EcranJuridique,
  LIBELLES_JURIDIQUE,
} from '../../src/features/juridique/index.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

export default function Juridique() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const { langue } = useLangue();
  const document = documentDe(doc);
  // Un lien inconnu : les conditions, plutôt qu'un écran vide.
  return (
    <EcranJuridique
      document={document ?? 'cgu'}
      l={LIBELLES_JURIDIQUE[screenLanguage(langue)]}
      surRetour={() => router.back()}
    />
  );
}
