/** « /boutique/commandes/signalement/:id » — F6.3, le signalement d'une commande reçue. */
import { router, useLocalSearchParams } from 'expo-router';

import { useAjoutPhotos, useCatalogue } from '../../../../src/features/catalogue/index.js';
import { dateHeure, LIBELLES_COMMANDE } from '../../../../src/features/commande/index.js';
import {
  EcranSignalement,
  LIBELLES_LITIGE,
  useSignalement,
} from '../../../../src/features/litige/index.js';

export default function SignalementBoutique() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { acces, langue } = useCatalogue();
  const s = useSignalement(acces, String(id));
  const photos = useAjoutPhotos(s.ajouterPhoto);
  return (
    <EcranSignalement
      l={LIBELLES_LITIGE[langue]}
      s={s}
      date={(iso) => dateHeure(iso, LIBELLES_COMMANDE[langue])}
      surPhotos={() => void photos.choisir(4 - s.photos.length)}
      surRetour={() => router.back()}
    />
  );
}
