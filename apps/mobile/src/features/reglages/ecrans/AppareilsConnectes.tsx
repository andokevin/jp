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
import { useCallback } from 'react';
import { useAppareils, useReverify, type ClientApi, type ScreenLanguage } from '@jp/identite';

import { ecouterReseau } from '../../../noyau/reseau-natif.js';
import { EcranAppareils } from './EcranAppareils.js';
import { EcranPreuveIdentite } from './EcranPreuveIdentite.js';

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

/** Monté à chaque 403, démonté après : c'est ce qui garantit un état neuf. */
function PreuveMontee({
  client,
  language,
  email,
  aUnMotDePasse,
  surConfirmation,
  surAnnulation,
}: {
  readonly client: ClientApi;
  readonly language: ScreenLanguage;
  readonly email: string;
  readonly aUnMotDePasse: boolean;
  readonly surConfirmation: () => void;
  readonly surAnnulation: () => void;
}) {
  // `onConfirmed` reçoit la fin de la fenêtre de confiance ; l'écran des
  // appareils n'en a pas besoin — il lui suffit de savoir qu'elle est ouverte
  // pour rejouer. Le serveur reste seul juge de sa durée.
  const onConfirmed = useCallback(() => surConfirmation(), [surConfirmation]);

  const flow = useReverify({
    client,
    email,
    hasPassword: aUnMotDePasse,
    subscribeNetwork: ecouterReseau,
    onConfirmed,
  });

  return (
    <EcranPreuveIdentite
      flow={flow}
      language={language}
      email={email}
      surAnnulation={surAnnulation}
    />
  );
}
