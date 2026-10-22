/**
 * Web — paiement (F4.1)
 *
 * Une seule page : l'atterrissage du navigateur au retour de Papi. Le
 * paiement lui-même vit dans l'application native et chez Papi.
 */
export const DOMAINE = 'paiement' as const;

export { RetourPaiement } from './screens/RetourPaiement.js';
export { issueDe, lienApplication } from './retour.js';
