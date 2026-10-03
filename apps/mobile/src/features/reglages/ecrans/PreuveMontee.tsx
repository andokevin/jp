/**
 * La preuve d'identité, montée à la demande — F0.2, décision D10
 *
 * **Monté à chaque 403, démonté après : c'est ce qui garantit un état neuf.**
 * `useReverify` termine sur `step: 'done'` ; une preuve restée montée
 * rouvrirait, dix minutes plus tard, sur un écran déjà validé où plus rien
 * n'est actionnable.
 *
 * Deux appelants aujourd'hui : « Appareils connectés » (F0.2) et la suppression
 * de compte (F0.11). Chacun dit POURQUOI il redemande *(`explication`)* et ce
 * qu'il fait de la confirmation — rejouer son propre geste.
 */
import { useCallback } from 'react';
import { useReverify, type ClientApi, type ScreenLanguage } from '@jp/identite';

import { ecouterReseau } from '../../../noyau/abonnements.js';
import { EcranPreuveIdentite } from './EcranPreuveIdentite.js';

export function PreuveMontee({
  client,
  language,
  email,
  aUnMotDePasse,
  surConfirmation,
  surAnnulation,
  explication,
  texteHorsLigne,
}: {
  readonly client: ClientApi;
  readonly language: ScreenLanguage;
  readonly email: string;
  readonly aUnMotDePasse: boolean;
  readonly surConfirmation: () => void;
  readonly surAnnulation: () => void;
  readonly explication?: string;
  readonly texteHorsLigne?: string;
}) {
  // `onConfirmed` reçoit la fin de la fenêtre de confiance ; les appelants
  // n'en ont pas besoin — il leur suffit de savoir qu'elle est ouverte pour
  // rejouer. Le serveur reste seul juge de sa durée.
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
      {...(explication !== undefined ? { explication } : {})}
      {...(texteHorsLigne !== undefined ? { texteHorsLigne } : {})}
    />
  );
}
