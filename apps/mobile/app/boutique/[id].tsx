/** « /boutique/:id » — F1.1 : rouvrir un article pour le modifier. */
import { useCallback } from 'react';
import { router, useLocalSearchParams } from 'expo-router';

import { EcranArticle, useCatalogue, useCharge } from '../../src/features/catalogue/index.js';
import { estHorsLigne, messageErreur } from '../../src/features/catalogue/erreur.js';
import { EtatChargement, EtatErreur } from '../../src/composants/etats.js';
import { PageVerification } from '../../src/features/verification/composants/cadre.js';

export default function ModifierArticle() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client, l, langue } = useCatalogue();
  const lire = useCallback(() => client.lire(String(id)), [client, id]);
  const fiche = useCharge(lire);
  if (fiche.etat.etat !== 'pret') {
    // Revue UX V2 — avant : un texte nu, sans retour ni « Réessayer ». Le
    // message est celui du serveur quand il en donne un (`messageErreur`).
    const e = fiche.etat;
    return (
      <PageVerification
        titre={l.mesArticles}
        horsLigne={e.etat === 'erreur' && estHorsLigne(e.erreur)}
        texteHorsLigne={l.horsLigne}
        surRetour={() => router.back()}
      >
        {e.etat === 'erreur' ? (
          <EtatErreur
            texte={messageErreur(l, e.erreur)}
            horsLigne={estHorsLigne(e.erreur)}
            reessayer={l.reessayer}
            surReessayer={fiche.recharger}
          />
        ) : (
          <EtatChargement texte={l.chargement} />
        )}
      </PageVerification>
    );
  }
  return (
    <EcranArticle
      l={l}
      langue={langue}
      client={client}
      existant={fiche.etat.donnee}
      surEnregistre={() => router.back()}
      surRetour={() => router.back()}
      // V2-2 (F1.8) — la copie s'ouvre à la place de l'original.
      surDuplique={(copie) =>
        router.replace({ pathname: '/boutique/[id]', params: { id: copie.id } })
      }
    />
  );
}
