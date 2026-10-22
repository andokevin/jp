/** « /boutique/commandes » — F3.9, les commandes payées de la boutique, et ses annulations. */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

import { useCatalogue } from '../../../src/features/catalogue/index.js';
import {
  compteAnnulations,
  EcranCommandes,
  LIBELLES_COMMANDE,
  useCommandesBoutique,
} from '../../../src/features/commande/index.js';

export default function CommandesRecues() {
  const { acces, langue } = useCatalogue();
  const l = LIBELLES_COMMANDE[langue];
  const commandes = useCommandesBoutique(acces);
  // Au retour d'une commande annulée : la liste et le compte relus.
  const premier = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (premier.current) {
        premier.current = false;
        return;
      }
      commandes.reessayer();
    }, [commandes]),
  );
  const e = commandes.etat;
  return (
    <EcranCommandes
      l={l}
      commandes={commandes}
      titre={l.recues}
      vide={l.recuesVide}
      pourBoutique
      avertissement={e.etat === 'pret' ? compteAnnulations(e.donnee, l) : null}
      surOuvrir={(id) => router.push({ pathname: '/boutique/commandes/[id]', params: { id } })}
      surRetour={() => router.back()}
    />
  );
}
