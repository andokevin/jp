/**
 * « /boutique » — F1.1 : sans boutique, l'ouvrir ; avec, « Mes articles ».
 * La liste est relue à chaque retour sur l'écran.
 */
import { useCallback, useRef } from 'react';
import { Share } from 'react-native';
import type { article } from '@jp/contracts';
import { router, useFocusEffect } from 'expo-router';

import {
  EcranMesArticles,
  EcranOuvrirBoutique,
  useBoutique,
  useCatalogue,
  useMesArticles,
  useTableauDeBord,
} from '../../src/features/catalogue/index.js';
import { EtatChargement } from '../../src/composants/etats.js';
import { PageVerification } from '../../src/features/verification/composants/cadre.js';
import { LIBELLES_COMMANDE } from '../../src/features/commande/index.js';
import { LIBELLES_FRAIS } from '../../src/features/livraison/index.js';
import { LIBELLES_ABONNEMENTS } from '../../src/features/abonnements/index.js';
import { LIBELLES_DIRECT } from '../../src/features/direct/index.js';
import { LIBELLES_QUESTIONS } from '../../src/features/questions/index.js';
import { LIBELLES_PROMOTION } from '../../src/features/promotion/index.js';
import { LIBELLES_FIDELITE } from '../../src/features/fidelite/index.js';
import { lienVitrine } from '../../src/features/vitrine/index.js';

export default function Boutique() {
  const { client, l } = useCatalogue();
  const boutique = useBoutique(client);
  if (boutique.etat.etat === 'chargement') {
    // Revue UX V2 — un écran blanc sans retour devient la page et son squelette.
    return (
      <PageVerification
        titre={l.mesArticles}
        horsLigne={false}
        texteHorsLigne={l.horsLigne}
        surRetour={() => router.back()}
      >
        <EtatChargement texte={l.chargement} />
      </PageVerification>
    );
  }
  if (boutique.etat.etat === 'pret' && boutique.etat.donnee === null) {
    return (
      <EcranOuvrirBoutique
        l={l}
        client={client}
        surOuverte={() => boutique.recharger()}
        surRetour={() => router.back()}
      />
    );
  }
  return (
    <Liste
      titre={boutique.etat.etat === 'pret' ? boutique.etat.donnee!.name : l.mesArticles}
      boutique={boutique.etat.etat === 'pret' ? boutique.etat.donnee : null}
    />
  );
}

function Liste({
  titre,
  boutique,
}: {
  readonly titre: string;
  readonly boutique: article.ShopOwn | null;
}) {
  const { client, l, langue } = useCatalogue();
  const liste = useMesArticles(client);
  // F1.19 (RC-4) — « Mes ventes », relu avec la liste.
  const ventes = useTableauDeBord(client);
  const premier = useRef(true);
  const { recharger } = liste;
  const rechargerVentes = ventes.recharger;
  // Revue — un seul « tout relire » : au retour sur l'écran ET au tirage,
  // la liste et le chiffre ne se contredisent jamais.
  const toutRecharger = useCallback(() => {
    recharger();
    rechargerVentes();
  }, [recharger, rechargerVentes]);
  useFocusEffect(
    useCallback(() => {
      if (premier.current) {
        premier.current = false;
        return;
      }
      toutRecharger();
    }, [toutRecharger]),
  );
  return (
    <EcranMesArticles
      l={l}
      titre={titre}
      liste={liste.etat}
      ventes={ventes.etat}
      surRecharger={toutRecharger}
      surNouvel={() => router.push('/boutique/nouveau')}
      surExpress={() => router.push('/boutique/express')}
      surLot={() => router.push('/boutique/lot')}
      surStock={() => router.push('/boutique/stock')}
      commandes={{
        libelle: LIBELLES_COMMANDE[langue].recues,
        surAppui: () => router.push('/boutique/commandes'),
      }}
      directs={{
        libelle: LIBELLES_DIRECT[langue].mesDirects,
        surAppui: () => router.push('/boutique/directs'),
      }}
      questions={{
        libelle: LIBELLES_QUESTIONS[langue].entree,
        surAppui: () => router.push('/boutique/questions'),
      }}
      abonnees={{
        libelle: LIBELLES_ABONNEMENTS[langue].mesAbonnees,
        surAppui: () => router.push('/boutique/abonnees'),
      }}
      promotions={{
        libelle: LIBELLES_PROMOTION[langue].entree,
        surAppui: () => router.push('/boutique/promotions'),
      }}
      clientes={{
        libelle: LIBELLES_FIDELITE[langue].entree,
        surAppui: () => router.push('/boutique/clientes'),
      }}
      frais={{
        libelle: LIBELLES_FRAIS[langue].entree,
        surAppui: () => router.push('/boutique/frais'),
      }}
      surOuvrir={(id) => router.push({ pathname: '/boutique/[id]', params: { id } })}
      surRetour={() => router.back()}
      // F1.11 (RV-9) — la vitrine à un appui ; le lien lisible (slug).
      {...(boutique
        ? {
            vitrine: {
              surVoir: () => router.push({ pathname: '/b/[ref]', params: { ref: boutique.slug } }),
              surPartager: () =>
                void Share.share({ message: `${boutique.name} — ${lienVitrine(boutique.slug)}` }),
              surPresentation: () => router.push('/boutique/presentation'),
              surDelai: () => router.push('/boutique/delai'),
              surArgent: () => router.push('/boutique/argent'),
            },
          }
        : {})}
    />
  );
}
