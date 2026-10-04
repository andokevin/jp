/**
 * L'adaptateur natif du profil acheteur — F0.5
 *
 * Le jumeau de `reglages/hooks/useCompte.ts`. Tout le parcours — brouillon,
 * refus, relecture jetée — vit dans `@jp/identite` ; ce fichier ne fait que ce
 * qui est natif : construire le client sur l'URL de base, lire le jeton à
 * chaque requête, brancher l'écoute du réseau de l'appareil.
 */
import { useMemo } from 'react';
import { ProfileClient, useProfile, type NetworkSubscription } from '@jp/identite';
import type { Language } from '@jp/i18n';

import { useEconomie } from '../../../noyau/EconomieContexte.js';
import { ecouterReseau } from '../../../noyau/abonnements.js';

export interface OptionsProfil {
  readonly base: string;
  readonly language: Language;
  /** Appelée à chaque requête : le jeton peut tourner pendant que l'écran est ouvert. */
  readonly token: () => string | null;
  readonly fetch?: typeof fetch;
  readonly subscribeNetwork?: NetworkSubscription;
}

export function useProfil(options: OptionsProfil) {
  // F0.9 — la préférence vient du fournisseur (une seule source) : une
  // bascule vaut tout de suite, le client est reconstruit avec le nouvel en-tête.
  const economieDonnees = useEconomie().actif;

  const client = useMemo(
    () =>
      new ProfileClient({
        base: options.base,
        language: options.language,
        token: options.token,
        dataSaver: economieDonnees,
        ...(options.fetch ? { fetch: options.fetch } : {}),
      }),
    [options.base, options.language, options.token, options.fetch, economieDonnees],
  );

  return useProfile({ client, subscribeNetwork: options.subscribeNetwork ?? ecouterReseau });
}
