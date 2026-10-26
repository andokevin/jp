/**
 * L'onglet « Accueil » (`/accueil`).
 *
 * Les bandeaux de compte sont posés ici, au-dessus du contenu : ils viennent
 * de `reglages`, l'écran de `coquille` ne les connaît pas.
 */
import { useCallback, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { EcranAccueil, LIBELLES_COQUILLE, useConnecte } from '../../src/features/coquille/index.js';
import {
  BandeauCompte,
  BandeauEconomie,
  useContexteCompte,
} from '../../src/features/reglages/index.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

export default function Accueil() {
  const { langue } = useLangue();
  const ecran = screenLanguage(langue);
  const { pastilles, recharger } = useConnecte();

  // Un compteur de visites, incrémenté quand l'accueil PERD le focus : au
  // retour, le bandeau d'économie est remonté (la confirmation « activée »
  // part à la navigation suivante, design F0.9 §3).
  const [visite, setVisite] = useState(0);
  useFocusEffect(
    useCallback(() => {
      recharger();
      return () => setVisite((v) => v + 1);
    }, [recharger]),
  );

  return (
    <EcranAccueil
      l={LIBELLES_COQUILLE[ecran]}
      nbPanier={pastilles.panier}
      nbNotifications={pastilles.notifications}
      bandeaux={
        <>
          <RechargerAuRetour />
          <BandeauCompte surAnnuler={() => router.push('/compte/programmee')} />
          <BandeauEconomie
            key={visite}
            langue={ecran}
            surModifier={() => router.push('/economie')}
          />
        </>
      }
      surPanier={() => router.navigate('/panier')}
      surNotifications={() => router.push('/notifications')}
    />
  );
}

/**
 * Relit l'état du compte quand l'accueil reprend le focus : une désactivation
 * faite dans la pile `compte/` (son propre fournisseur) n'est pas vue ici
 * autrement. Le premier focus est sauté : le montage vient de charger.
 */
function RechargerAuRetour() {
  const { compte } = useContexteCompte();
  const premier = useRef(true);
  const { reload } = compte;
  useFocusEffect(
    useCallback(() => {
      if (premier.current) {
        premier.current = false;
        return;
      }
      void reload();
    }, [reload]),
  );
  return null;
}
