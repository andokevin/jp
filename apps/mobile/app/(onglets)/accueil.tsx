/**
 * L'onglet « Accueil » (`/accueil`) — et, sous « Découvrir », la découverte
 * (lot B : catégories, boutiques vérifiées, nouveautés).
 *
 * Les bandeaux de compte sont posés ici, au-dessus du contenu : ils viennent
 * de `reglages`, l'écran de `coquille` ne les connaît pas.
 */
import { useCallback, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { screenLanguage } from '@jp/identite';

import { EcranAccueil, LIBELLES_COQUILLE, useConnecte } from '../../src/features/coquille/index.js';
import {
  FilDecouverte,
  LIBELLES_DECOUVERTE,
  useDecouverte,
} from '../../src/features/decouverte/index.js';
import {
  BandeauCompte,
  BandeauEconomie,
  useContexteCompte,
} from '../../src/features/reglages/index.js';
import {
  BandeauDirects,
  LIBELLES_DIRECT,
  useDirectsEnCours,
} from '../../src/features/direct/index.js';
import { LIBELLES_FIL, LienFil } from '../../src/features/fil/index.js';
import { baseApi } from '../../src/noyau/config.js';
import { useEconomie } from '../../src/noyau/EconomieContexte.js';
import { useLangue } from '../../src/noyau/LangueContexte.js';

const BASE = baseApi(process.env);

export default function Accueil() {
  const { langue } = useLangue();
  const ecran = screenLanguage(langue);
  const { pastilles, recharger } = useConnecte();
  const { actif: economie } = useEconomie();
  const decouverte = useDecouverte({ base: BASE, language: langue });
  // V2-4a — les directs en cours, en tête de l'accueil (relus toutes les 30 s).
  const directs = useDirectsEnCours({ base: BASE, language: langue });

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
          <LienFil l={LIBELLES_FIL[ecran]} surAppui={() => router.push('/fil')} />
          <BandeauDirects
            l={LIBELLES_DIRECT[ecran]}
            directs={directs}
            surOuvrir={(id) => router.push({ pathname: '/direct/[id]', params: { id } })}
          />
          <BandeauCompte surAnnuler={() => router.push('/compte/programmee')} />
          <BandeauEconomie
            key={visite}
            langue={ecran}
            surModifier={() => router.push('/economie')}
          />
        </>
      }
      decouverte={
        <FilDecouverte
          l={LIBELLES_DECOUVERTE[ecran]}
          langue={ecran}
          etat={decouverte.etat}
          categorie={decouverte.categorie}
          economie={economie}
          surCategorie={decouverte.choisirCategorie}
          surBoutique={(ref) => router.push({ pathname: '/b/[ref]', params: { ref } })}
          surArticle={(id) => router.push({ pathname: '/article/[id]', params: { id } })}
          surSuite={decouverte.suite}
          surReessayer={decouverte.actualiser}
        />
      }
      actualisation={{
        enCours: decouverte.etat.etat === 'pret' && decouverte.etat.enCours,
        surActualiser: () => {
          decouverte.actualiser();
          recharger();
        },
      }}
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
