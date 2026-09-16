/**
 * L'adaptateur natif de la vérification — F0.6
 *
 * Le jumeau de `hooks/useAuthOtp.ts` : une trentaine de lignes, parce que tout
 * le reste — transitions, vues, boucle courte, libellés — vit dans
 * `@jp/identite` et n'existe qu'une fois.
 *
 * Quatre choses sont proprement natives et ne peuvent pas descendre dans le
 * paquet partagé : le client HTTP construit sur l'URL de base, **le jeton lu
 * dans le trousseau**, les deux abonnements de l'appareil, et l'ouverture du
 * navigateur système.
 */
import { useEffect, useMemo, useState } from 'react';
import { Linking } from 'react-native';
import {
  useVerification as useParcours,
  VerificationClient,
  POLL_MS,
  POLL_MS_DATA_SAVER,
} from '@jp/identite';
import type { Language } from '@jp/i18n';

import { ecouterPremierPlan, ecouterReseau } from '../../../noyau/abonnements.js';
import { CLES, type MagasinLecture } from '../../../noyau/magasin.js';

export interface OptionsVerificationNative {
  readonly base: string;
  readonly language: Language;
  /**
   * Rend le jeton d'accès courant. Appelée **à chaque requête** par le client :
   * une vérification dure plusieurs minutes et traverse une sortie de
   * l'application, le jeton a le temps de tourner *(voir `verification-api.ts`)*.
   */
  readonly token: () => string | null;
  /** Injectables pour les tests — sans eux, les modules natifs sont utilisés. */
  readonly fetch?: typeof fetch;
  readonly subscribeNetwork?: Parameters<typeof useParcours>[0]['subscribeNetwork'];
  readonly subscribeForeground?: Parameters<typeof useParcours>[0]['subscribeForeground'];
  readonly openProvider?: (url: string) => void;
  /** Voir `useAuthOtp` : on LIT la préférence, on ne l'écrit jamais d'ici. */
  readonly magasin?: MagasinLecture;
}

export function useVerification(options: OptionsVerificationNative) {
  // Même lecture asynchrone qu'en F0.1, et pour la même raison : tant que le
  // magasin n'a pas répondu, on part sur le défaut historique.
  const [economieDonnees, setEconomieDonnees] = useState(false);
  useEffect(() => {
    if (!options.magasin) return undefined;
    let annule = false;
    void options.magasin.lire(CLES.economieDonnees).then((valeur) => {
      if (annule) return;
      setEconomieDonnees(valeur === 'true');
    });
    return () => {
      annule = true;
    };
  }, [options.magasin]);

  const client = useMemo(
    () =>
      new VerificationClient({
        base: options.base,
        language: options.language,
        token: options.token,
        dataSaver: economieDonnees,
        ...(options.fetch ? { fetch: options.fetch } : {}),
      }),
    [options.base, options.language, options.token, options.fetch, economieDonnees],
  );

  return useParcours({
    client,
    subscribeNetwork: options.subscribeNetwork ?? ecouterReseau,
    subscribeForeground: options.subscribeForeground ?? ecouterPremierPlan,
    // En économie de données, la boucle passe de 5 s à 30 s. Le verdict arrive
    // avec jusqu'à une demi-minute de retard : c'est le prix annoncé de la
    // préférence, et le retour au premier plan reste immédiat.
    pollMs: economieDonnees ? POLL_MS_DATA_SAVER : POLL_MS,
    openProvider:
      options.openProvider ??
      ((url: string) => {
        /*
         * `Linking` et non un navigateur intégré : `expo-web-browser` n'est pas
         * dans les dépendances, et l'ajouter pour F0.6 dépasse le sprint. La
         * conséquence est visible — on quitte l'application, on y revient par
         * le bouton système — et c'est exactement le cas que l'écoute du
         * premier plan couvre. À reprendre le jour où l'onglet intégré entre
         * dans le projet : il garde la personne dans l'application.
         */
        void Linking.openURL(url);
      }),
  });
}
