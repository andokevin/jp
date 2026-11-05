/**
 * « /boutique/argent » — lot MVP 6, ce que JP doit à la boutique ; lot R, les
 * retraits qu'elle demande.
 *
 * Une demande réussie relit les deux : le disponible baisse du montant bloqué,
 * et le retrait en cours apparaît. Un appui répété garde sa clé
 * (`useEnvoiUnique`) : une coupure ne crée pas deux demandes.
 */
import { router } from 'expo-router';

import {
  EcranArgent,
  messageErreur,
  useArgent,
  useCatalogue,
  useRetraits,
} from '../../src/features/catalogue/index.js';
import { dateHeure, LIBELLES_COMMANDE } from '../../src/features/commande/index.js';
import { useEnvoiUnique } from '../../src/noyau/useEnvoiUnique.js';

export default function Argent() {
  const { client, l, langue } = useCatalogue();
  const argent = useArgent(client);
  const retraits = useRetraits(client);
  const envoyer = useEnvoiUnique();
  return (
    <EcranArgent
      l={l}
      argent={argent}
      retraits={retraits}
      surDemanderRetrait={async (montant) => {
        try {
          await envoyer({ montant }, (cle) => client.demanderRetrait(montant, cle));
          argent.recharger();
          retraits.recharger();
          return null;
        } catch (e) {
          return messageErreur(l, e);
        }
      }}
      date={(iso) => dateHeure(iso, LIBELLES_COMMANDE[langue])}
      surRetour={() => router.back()}
    />
  );
}
