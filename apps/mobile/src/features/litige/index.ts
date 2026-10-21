/**
 * Mobile — litige
 *
 * Écrans, composants, hooks et appels API du domaine. Chaque écran couvre
 * les quatre états : chargement, vide, erreur, hors ligne.
 *
 * F6.3 / F6.4 — le signalement d'un problème sur une commande : un fil entre
 * l'acheteuse et la boutique, des photos, et rien qui promette un arbitre ou
 * un remboursement par JP.
 */

export const DOMAINE = 'litige' as const;

export { ClientLitige } from './api.js';
export { EcranSignalement } from './ecrans/EcranSignalement.js';
export { useSignalement, type UseSignalement } from './hooks/useSignalement.js';
export { LIBELLES_LITIGE, type LibellesLitige } from './libelles.js';
export {
  erreurAvis,
  erreurLitige,
  etoiles,
  lienAvis,
  lienSignalement,
  mentionDossier,
  saisieAvis,
  saisieOuverture,
  signalable,
} from './vue.js';

// F6.1 — les avis vérifiés.
export { EcranAvis } from './ecrans/EcranAvis.js';
export { useAvis, type UseAvis } from './hooks/useAvis.js';
