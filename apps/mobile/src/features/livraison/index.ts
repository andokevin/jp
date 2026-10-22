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
export { ClientLivraison } from './api.js';
export { EcranCarnet } from './ecrans/EcranCarnet.js';
export { useCarnet } from './hooks/useCarnet.js';
export { LIBELLES_ADRESSES } from './libelles.js';

// F3.5 — les frais de livraison par zone.
export { EcranTarifs } from './ecrans/EcranTarifs.js';
export { useTarifs } from './hooks/useTarifs.js';
export { LIBELLES_FRAIS } from './libelles-frais.js';
