/**
 * L'adaptateur natif du flow — F0.1
 *
 * Le jumeau exact de `apps/web/src/features/identite/hooks/useAuthOtp.ts`, et
 * c'est le but : les deux font une vingtaine de lignes parce que les cent
 * autres — transitions, décompte, auto-vérification au sixième chiffre — sont
 * dans `@jp/identite` et n'existent qu'une fois.
 *
 * Ne reste ici que ce qui est proprement natif : le client HTTP construit sur
 * l'URL de base, et la préférence « économie de données » lue dans le magasin
 * de l'appareil. L'écoute du réseau, elle, sert aussi à F0.6 : elle vit
 * désormais dans `noyau/abonnements.ts`.
 */
import { useMemo } from 'react';
import { IdentityClient, useAuthOtp as useFlow, type NetworkSubscription } from '@jp/identite';
import type { Language } from '@jp/i18n';
import type { auth } from '@jp/contracts';

import { useEconomie } from '../../../noyau/EconomieContexte.js';
import { ecouterReseau } from '../../../noyau/abonnements.js';
import { libelleAppareil } from '../../../noyau/libelle-appareil.js';
import { echeanceRenvoi } from '../../../noyau/renvoi.js';
import { fetchDev } from '../../../noyau/fetch-dev.js';
import { ordinaire } from '../../../noyau/stockage.js';

/** F0.14 (RD-6) — un seul magasin pour tout l'appareil : créé une fois. */
const ECHEANCE_RENVOI = echeanceRenvoi(ordinaire);

export interface NativeFlowOptions {
  readonly base: string;
  readonly language: Language;
  /** Injectable pour les tests. */
  readonly fetch?: typeof fetch;
  /** Injectable pour les tests — `undefined` désactive l'écoute. */
  readonly subscribeNetwork?: NetworkSubscription;
  /** Appelé une fois la session ouverte ET le prénom connu. */
  readonly onSession?: (session: auth.SessionResponse) => void;
  /** F0.10 — le jeton invité à joindre à la vérification du code. */
  readonly guestToken?: () => string | null;
  /** F0.10 — le code est vérifié (avant l'étape prénom). */
  readonly onCodeVerified?: (session: auth.SessionResponse) => void;
}

export function useAuthOtp(options: NativeFlowOptions) {
  // F0.9 — la préférence vient du fournisseur (une seule source) : une
  // bascule vaut tout de suite, le client est reconstruit avec le nouvel en-tête.
  const dataSaver = useEconomie().actif;

  const client = useMemo(
    () =>
      new IdentityClient({
        base: options.base,
        language: options.language,
        // Posé ICI parce que le serveur n'écrit ce libellé qu'à l'ouverture de
        // la session. Envoyé plus tard, il arriverait après la ligne qu'il
        // devait nommer.
        deviceLabel: libelleAppareil(),
        dataSaver,
        // En développement, un échec réseau dit son adresse et sa raison (noyau/fetch-dev).
        ...(options.fetch ? { fetch: options.fetch } : __DEV__ ? { fetch: fetchDev } : {}),
      }),
    [options.base, options.language, options.fetch, dataSaver],
  );

  return useFlow({
    client,
    subscribeNetwork: options.subscribeNetwork ?? ecouterReseau,
    // Data-saving désactive l'auto-verify au sixième chiffre : un appel de
    // moins par tentative. Le bouton reste, l'utilisatrice valide elle-même.
    autoVerifyOnComplete: !dataSaver,
    ...(options.onSession ? { onSession: options.onSession } : {}),
    ...(options.guestToken ? { guestToken: options.guestToken } : {}),
    ...(options.onCodeVerified ? { onCodeVerified: options.onCodeVerified } : {}),
    resendDeadline: ECHEANCE_RENVOI,
  });
}

export type { Flow, FlowState } from '@jp/identite';
