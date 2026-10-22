/**
 * Les abonnements de l'appareil — réseau et premier plan
 *
 * **Ce fichier n'est pas exporté par `src/index.ts`, et c'est délibéré** :
 * `NetInfo` est un module natif, que `vitest` ne sait pas charger. C'est la
 * même règle que `stockage.ts` — ce qui touche l'appareil reste importé
 * directement par les écrans, jamais par la porte d'entrée testée.
 *
 * Les deux abonnements sont déclarés au niveau du MODULE, donc stables d'un
 * rendu à l'autre. Écrits en ligne dans l'appel d'un hook, ils seraient un
 * objet neuf à chaque frappe, et l'effet se réabonnerait à chaque lettre tapée.
 */
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import type { NetworkSubscription, ForegroundSubscription } from '@jp/identite';

import { estEnLigne } from './reseau.js';

/**
 * L'écoute du réseau, version native.
 *
 * Deux pièges de NetInfo, tous deux résolus ici :
 *
 *   1. **`isInternetReachable` peut valoir `null`** — « je suis en train de
 *      vérifier ». La règle est dans `reseau.ts`, sortie d'ici pour qu'un test
 *      la tienne : le doute n'est pas une coupure.
 *   2. **L'abonnement émet aussitôt l'état courant**, puis à chaque
 *      changement. C'est ce qui couvre l'application ouverte alors que le
 *      réseau est DÉJÀ tombé.
 *
 * La comparaison avec l'état précédent évite de réémettre la même transition à
 * chaque battement de NetInfo.
 */
export const ecouterReseau: NetworkSubscription = ({ onOffline, onOnline }) => {
  let precedent: boolean | null = null;
  return NetInfo.addEventListener((etat) => {
    const enLigne = estEnLigne(etat);
    if (enLigne === precedent) return;
    precedent = enLigne;
    // En développement : d'où vient un « pas de connexion » qu'aucune requête n'explique.
    if (__DEV__)
      console.warn('[dev] réseau :', enLigne ? 'en ligne' : 'HORS LIGNE', {
        type: etat.type,
        isConnected: etat.isConnected,
        isInternetReachable: etat.isInternetReachable,
      });
    if (enLigne) onOnline();
    else onOffline();
  });
};

/**
 * Le retour au premier plan — **le cas qui fait exister ce fichier**.
 *
 * La vérification est le seul parcours qui sort de l'application : on part
 * dans un navigateur, et on revient. Sans cet abonnement, l'écran de statut
 * rendu avant le départ resterait figé sur ce qu'il savait à ce moment-là, et
 * la personne croirait que rien ne s'est passé.
 *
 * `'active'` seulement : `'inactive'` est l'état transitoire d'iOS pendant la
 * bascule d'application ou l'ouverture du centre de contrôle. Le traiter comme
 * un retour déclencherait une requête à chaque coup d'œil sur les
 * notifications.
 */
export const ecouterPremierPlan: ForegroundSubscription = (onForeground) => {
  const abonnement = AppState.addEventListener('change', (etat) => {
    if (etat === 'active') onForeground();
  });
  return () => abonnement.remove();
};
