/**
 * L'adaptateur natif du flow — F0.1
 *
 * Le jumeau exact de `apps/web/src/features/identite/hooks/useAuthOtp.ts`, et
 * c'est le but : les deux font une vingtaine de lignes parce que les cent
 * autres — transitions, décompte, auto-vérification au sixième chiffre — sont
 * dans `@jp/identite` et n'existent qu'une fois.
 *
 * Ne reste ici que le client HTTP construit sur l'URL de base, et la lecture
 * de la préférence « économie de données ». **L'écoute du réseau est partie
 * dans `noyau/reseau-natif.ts`** *(F0.2)* : trois appelants en ont désormais
 * besoin — ce parcours, l'écran des appareils, et la file hors ligne.
 */
import { useEffect, useMemo, useState } from 'react';
import { IdentityClient, useAuthOtp as useFlow, type NetworkSubscription } from '@jp/identite';
import type { Language } from '@jp/i18n';
import type { auth } from '@jp/contracts';

import { ecouterReseau } from '../../../noyau/reseau-natif.js';
import { libelleAppareil } from '../../../noyau/libelle-appareil.js';
import { CLES, type MagasinLecture } from '../../../noyau/magasin.js';

export interface NativeFlowOptions {
  readonly base: string;
  readonly language: Language;
  /** Injectable pour les tests. */
  readonly fetch?: typeof fetch;
  /** Injectable pour les tests — `undefined` désactive l'écoute. */
  readonly subscribeNetwork?: NetworkSubscription;
  /** Appelé une fois la session ouverte ET le prénom connu. */
  readonly onSession?: (session: auth.SessionResponse) => void;
  /**
   * Le magasin dans lequel on lit la préférence « économie de données »
   * (`CLES.economieDonnees`). Facultatif : sans magasin, la préférence est
   * considérée à `false` — comportement historique, aucun changement pour
   * les tests qui n'en passent pas.
   *
   * On lit UNIQUEMENT — d'où `MagasinLecture` (Pick<Magasin, 'lire'>).
   * Écrire la préférence est le travail d'un écran de réglages, pas du
   * hook d'authentification.
   */
  readonly magasin?: MagasinLecture;
}

export function useAuthOtp(options: NativeFlowOptions) {
  // ── Lecture asynchrone de la préférence « économie de données » ──────────
  //
  // Le magasin est asynchrone (AsyncStorage). Tant que la lecture n'a pas
  // rendu, on part sur le défaut historique (`false`) — comportement inchangé
  // pour l'utilisatrice qui n'a jamais touché la préférence, et pas plus lent
  // que ce qu'on avait avant l'ajout.
  //
  // AsyncStorage ne stocke que du texte : on compare à la string `'true'`.
  // Toute autre valeur — `null`, `'false'`, une valeur corrompue — retombe
  // sur le défaut. C'est intentionnel : une préférence illisible ne doit
  // pas bloquer l'appli, elle doit reprendre le comportement standard.
  const [dataSaver, setDataSaver] = useState(false);
  useEffect(() => {
    if (!options.magasin) return undefined;
    // Cancel-guard : si le composant est démonté avant que la promesse
    // se résolve, on ne veut pas appeler setDataSaver sur un hook mort
    // (React râlerait avec « Can't perform a React state update on an
    // unmounted component »).
    let cancelled = false;
    void options.magasin.lire(CLES.economieDonnees).then((valeur) => {
      if (cancelled) return;
      setDataSaver(valeur === 'true');
    });
    return () => {
      cancelled = true;
    };
  }, [options.magasin]);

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
        ...(options.fetch ? { fetch: options.fetch } : {}),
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
  });
}

export type { Flow, FlowState } from '@jp/identite';
