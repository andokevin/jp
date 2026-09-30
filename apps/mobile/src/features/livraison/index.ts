/**
 * Mobile — livraison
 *
 * Écrans, composants, hooks et appels API du domaine. Chaque écran couvre
 * les quatre états : chargement, vide, erreur, hors ligne.
 */

export const DOMAINE = 'livraison' as const;

// F0.16 — le numéro du destinataire, vérifié par SMS.
export { ChampTelephone } from './composants/ChampTelephone.js';
export { EcranTelephone } from './ecrans/EcranTelephone.js';
export { useVerificationTelephone } from './hooks/useVerificationTelephone.js';

// F3.3 — le carnet d'adresses.
export { ClientAdresses } from './api.js';
export { EcranCarnet } from './ecrans/EcranCarnet.js';
export { useCarnet } from './hooks/useCarnet.js';
export { LIBELLES_ADRESSES } from './libelles.js';
