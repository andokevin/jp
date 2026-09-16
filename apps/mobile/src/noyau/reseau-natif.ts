/**
 * L'écoute du réseau, version appareil — S8.4
 *
 * **Ce fichier importe NetInfo. Il n'est donc PAS réexporté par `src/index.ts`**,
 * comme `stockage.ts` : les paquets natifs ne se chargent pas dans un test
 * Node. La DÉCISION, elle — « le doute n'est pas une coupure » — vit dans
 * `reseau.ts`, pur et testé.
 *
 * Il est ici, et non dans un hook, parce que trois appelants en ont désormais
 * besoin : le parcours de connexion, l'écran des appareils, et la file hors
 * ligne. Déclaré au niveau du MODULE, l'abonnement est stable d'un rendu à
 * l'autre — écrit en ligne dans un appel de hook, il serait un objet neuf à
 * chaque frappe, et l'effet se réabonnerait à chaque touche.
 */
import NetInfo from '@react-native-community/netinfo';
import type { NetworkSubscription } from '@jp/identite';

import { estEnLigne } from './reseau.js';

/**
 * Deux pièges de NetInfo, tous deux résolus ici :
 *
 *   1. **`isInternetReachable` peut valoir `null`** — « je suis en train de
 *      vérifier ». La règle est dans `reseau.ts` pour qu'un test la tienne.
 *   2. **L'abonnement émet aussitôt l'état courant**, puis à chaque
 *      changement. C'est ce qui couvre l'application ouverte alors que le
 *      réseau est DÉJÀ tombé — le cas que le web doit rattraper à la main
 *      avec `navigator.onLine`, faute d'événement.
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
    if (enLigne) onOnline();
    else onOffline();
  });
};
