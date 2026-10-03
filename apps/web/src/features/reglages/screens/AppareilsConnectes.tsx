/**
 * Le branchement de l'écran des appareils — F0.2, version web
 *
 * Jumeau du natif, et pour la même raison : `useReverify` termine sur
 * `step: 'done'`, et un écran de preuve qui resterait monté rouvrirait, dix
 * minutes plus tard, sur un formulaire déjà validé où plus rien n'est
 * actionnable. Le montage CONDITIONNEL de `PreuveMontee` fabrique un état neuf
 * à chaque 403.
 *
 * C'est le genre de détail qu'on ne voit jamais en développement — la fenêtre
 * de confiance y est toujours ouverte — et qui se manifeste en recette par un
 * écran mort.
 */
import { useCallback } from 'react';
import { useAppareils, useReverify, type ClientApi, type ScreenLanguage } from '@jp/identite';

import { AppareilsScreen } from './AppareilsScreen.js';
import { ReverifyScreen } from './ReverifyScreen.js';

/** L'écoute du navigateur — identique à celle du parcours de connexion. */
const ecouterNavigateur = ({
  onOffline,
  onOnline,
}: {
  readonly onOffline: () => void;
  readonly onOnline: () => void;
}) => {
  globalThis.addEventListener('offline', onOffline);
  globalThis.addEventListener('online', onOnline);
  // Un onglet ouvert alors que la connexion est DÉJÀ tombée ne recevra jamais
  // d'événement `offline` : sans cette lecture, il afficherait des boutons
  // actifs menant à une erreur.
  if (globalThis.navigator?.onLine === false) onOffline();
  return () => {
    globalThis.removeEventListener('offline', onOffline);
    globalThis.removeEventListener('online', onOnline);
  };
};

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
  readonly email: string;
  readonly aUnMotDePasse: boolean;
  readonly surRetour: () => void;
  readonly surSessionPerdue: (motif: 'perimee' | 'reutilisation') => void;
}) {
  const appareils = useAppareils({
    client,
    subscribeNetwork: ecouterNavigateur,
    onSessionPerdue: surSessionPerdue,
  });

  return (
    <AppareilsScreen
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
  const onConfirmed = useCallback(() => surConfirmation(), [surConfirmation]);

  const flow = useReverify({
    client,
    email,
    hasPassword: aUnMotDePasse,
    subscribeNetwork: ecouterNavigateur,
    onConfirmed,
  });

  return (
    <ReverifyScreen flow={flow} language={language} email={email} surAnnulation={surAnnulation} />
  );
}
