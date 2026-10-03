/**
 * Le branchement de l'écran des appareils — F0.2
 *
 * Il tient les deux hooks ensemble et ne rend rien lui-même. La raison d'être
 * de ce fichier est **le remontage de l'écran de preuve** : `useReverify`
 * termine sur `step: 'done'`, et une feuille modale qui resterait montée
 * rouvrirait, dix minutes plus tard, sur un écran déjà validé où plus rien
 * n'est actionnable.
 *
 * D'où le montage CONDITIONNEL de `PreuveMontee` : chaque 403 fabrique un état
 * neuf. C'est le genre de détail qu'on ne voit pas en développement — la
 * fenêtre de confiance y est toujours ouverte — et qui se manifeste en recette
 * par un écran mort.
 */
import { useAppareils, type ClientApi, type ScreenLanguage } from '@jp/identite';

import { ecouterReseau } from '../../../noyau/abonnements.js';
import { EcranAppareils } from './EcranAppareils.js';
import { PreuveMontee } from './PreuveMontee.js';

export function AppareilsConnectes({
  client,
  language,
  email,
  aUnMotDePasse,
  surRetour,
  surSessionPerdue,
}: {
  readonly client: ClientApi;
  readonly language: ScreenLanguage;
  /** L'adresse du compte — pour l'envoi du code de preuve, et son affichage masqué. */
  readonly email: string;
  readonly aUnMotDePasse: boolean;
  readonly surRetour: () => void;
  readonly surSessionPerdue: (motif: 'perimee' | 'reutilisation') => void;
}) {
  const appareils = useAppareils({
    client,
    subscribeNetwork: ecouterReseau,
    onSessionPerdue: surSessionPerdue,
  });

  return (
    <EcranAppareils
      appareils={appareils}
      language={language}
      surRetour={surRetour}
      preuve={
        appareils.state.proof ? (
          <PreuveMontee
            client={client}
            language={language}
            email={email}
            aUnMotDePasse={aUnMotDePasse}
            surConfirmation={appareils.preuveFaite}
            surAnnulation={appareils.preuveAnnulee}
          />
        ) : null
      }
    />
  );
}
